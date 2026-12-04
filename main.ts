// Nonogram solver — written from scratch for make.fun nonogram-solver-01.
// Strategy: exact per-line feasibility (forward/backward DP over block states)
// propagated to a fixed point, then depth-first search branching on whole
// lines (fewest completions first). No clock, no randomness: the search is
// capped by a deterministic node budget, so two runs are byte-identical.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const UNKNOWN = -1;
const EMPTY = 0;
const FILLED = 1;

// ---------- line feasibility ----------
// State while scanning a line left to right: (block index, current run).
// run == 0 means not inside a block; otherwise 1..clues[block].
function stateKey(bi: number, run: number): number {
  return bi * 64 + run;
}

// For a line with known cells (-1/0/1) and clues, return for every cell
// whether it can be filled / empty in some valid completion, or null when
// no completion exists.
function lineOptions(
  known: Int8Array,
  clues: number[],
): { fill: boolean[]; empty: boolean[] } | null {
  const n = known.length;
  const k = clues.length;
  const accepting = (bi: number, run: number): boolean =>
    (bi === k && run === 0) || (k > 0 && bi === k - 1 && run === clues[bi]);

  // Forward reachable states after each position.
  const fwd: Set<number>[] = [];
  fwd.push(new Set([stateKey(0, 0)]));
  for (let pos = 0; pos < n; pos++) {
    const next = new Set<number>();
    const knownV = known[pos];
    for (const s of fwd[pos]!) {
      const bi = Math.floor(s / 64);
      const run = s % 64;
      // Place empty.
      if (knownV !== FILLED) {
        if (run === 0) next.add(stateKey(bi, 0));
        else if (bi < k && run === clues[bi]) next.add(stateKey(bi + 1, 0));
      }
      // Place filled.
      if (knownV !== EMPTY && bi < k && run < clues[bi]) {
        next.add(stateKey(bi, run + 1));
      }
    }
    fwd.push(next);
    if (next.size === 0) return null;
  }
  let anyAccept = false;
  for (const s of fwd[n]!) {
    if (accepting(Math.floor(s / 64), s % 64)) {
      anyAccept = true;
      break;
    }
  }
  if (!anyAccept) return null;

  // Backward: states at each position from which a completion exists.
  const bwd: Set<number>[] = [];
  const last = new Set<number>();
  for (const s of fwd[n]!) {
    if (accepting(Math.floor(s / 64), s % 64)) last.add(s);
  }
  bwd.push(last);
  for (let pos = n - 1; pos >= 0; pos--) {
    const cur = new Set<number>();
    const knownV = known[pos];
    for (const s of fwd[pos]!) {
      const bi = Math.floor(s / 64);
      const run = s % 64;
      // Empty transition.
      if (knownV !== FILLED) {
        let t = -1;
        if (run === 0) t = stateKey(bi, 0);
        else if (bi < k && run === clues[bi]) t = stateKey(bi + 1, 0);
        if (t >= 0 && bwd[0]!.has(t)) cur.add(s);
      }
      // Filled transition.
      if (knownV !== EMPTY && bi < k && run < clues[bi]) {
        const t = stateKey(bi, run + 1);
        if (bwd[0]!.has(t)) cur.add(s);
      }
    }
    bwd.unshift(cur);
  }

  const fill: boolean[] = new Array(n).fill(false);
  const empty: boolean[] = new Array(n).fill(false);
  for (let pos = 0; pos < n; pos++) {
    const knownV = known[pos];
    for (const s of fwd[pos]!) {
      const bi = Math.floor(s / 64);
      const run = s % 64;
      if (knownV !== FILLED) {
        let t = -1;
        if (run === 0) t = stateKey(bi, 0);
        else if (bi < k && run === clues[bi]) t = stateKey(bi + 1, 0);
        if (t >= 0 && bwd[pos + 1]!.has(t)) empty[pos] = true;
      }
      if (knownV !== EMPTY && bi < k && run < clues[bi]) {
        const t = stateKey(bi, run + 1);
        if (bwd[pos + 1]!.has(t)) fill[pos] = true;
      }
    }
  }
  return { fill, empty };
}

// Enumerate valid completions of a line (each an Int8Array of 0/1), up to
// `limit` of them. Uses the backward sets from lineOptions for pruning.
function lineCompletions(
  known: Int8Array,
  clues: number[],
  limit: number,
): Int8Array[] {
  const n = known.length;
  const k = clues.length;
  const accepting = (bi: number, run: number): boolean =>
    (bi === k && run === 0) || (k > 0 && bi === k - 1 && run === clues[bi]);

  const fwd: Set<number>[] = [];
  fwd.push(new Set([stateKey(0, 0)]));
  for (let pos = 0; pos < n; pos++) {
    const next = new Set<number>();
    const knownV = known[pos];
    for (const s of fwd[pos]!) {
      const bi = Math.floor(s / 64);
      const run = s % 64;
      if (knownV !== FILLED) {
        if (run === 0) next.add(stateKey(bi, 0));
        else if (bi < k && run === clues[bi]) next.add(stateKey(bi + 1, 0));
      }
      if (knownV !== EMPTY && bi < k && run < clues[bi]) {
        next.add(stateKey(bi, run + 1));
      }
    }
    fwd.push(next);
    if (next.size === 0) return [];
  }
  const bwd: Set<number>[] = [];
  const last = new Set<number>();
  for (const s of fwd[n]!) {
    if (accepting(Math.floor(s / 64), s % 64)) last.add(s);
  }
  bwd.push(last);
  for (let pos = n - 1; pos >= 0; pos--) {
    const cur = new Set<number>();
    const knownV = known[pos];
    for (const s of fwd[pos]!) {
      const bi = Math.floor(s / 64);
      const run = s % 64;
      if (knownV !== FILLED) {
        let t = -1;
        if (run === 0) t = stateKey(bi, 0);
        else if (bi < k && run === clues[bi]) t = stateKey(bi + 1, 0);
        if (t >= 0 && bwd[0]!.has(t)) cur.add(s);
      }
      if (knownV !== EMPTY && bi < k && run < clues[bi]) {
        const t = stateKey(bi, run + 1);
        if (bwd[0]!.has(t)) cur.add(s);
      }
    }
    bwd.unshift(cur);
  }

  const out: Int8Array[] = [];
  const cur = new Int8Array(n);
  const dfs = (pos: number, bi: number, run: number): void => {
    if (out.length >= limit) return;
    if (pos === n) {
      if (accepting(bi, run)) out.push(Int8Array.from(cur));
      return;
    }
    const knownV = known[pos];
    // Try filled first: planted density is above one half.
    if (knownV !== EMPTY && bi < k && run < clues[bi]) {
      const t = stateKey(bi, run + 1);
      if (bwd[pos + 1]!.has(t)) {
        cur[pos] = FILLED;
        dfs(pos + 1, bi, run + 1);
      }
    }
    if (out.length >= limit) return;
    if (knownV !== FILLED) {
      let t = -1;
      let nbi = bi;
      if (run === 0) t = stateKey(bi, 0);
      else if (bi < k && run === clues[bi]) {
        t = stateKey(bi + 1, 0);
        nbi = bi + 1;
      }
      if (t >= 0 && bwd[pos + 1]!.has(t)) {
        cur[pos] = EMPTY;
        dfs(pos + 1, nbi, 0);
      }
    }
  };
  dfs(0, 0, 0);
  return out;
}

// ---------- puzzle solving ----------

type Puzzle = {
  width: number;
  height: number;
  rows: number[][];
  cols: number[][];
};

function parsePuzzle(text: string): Puzzle {
  const lines = text.split('\n');
  const [width, height] = lines[0]!.trim().split(/\s+/).map(Number);
  const clue = (line: string | undefined): number[] => {
    const t = (line ?? '').trim();
    if (t === '' || t === '0') return [];
    return t.split(/\s+/).map(Number);
  };
  const rows: number[][] = [];
  const cols: number[][] = [];
  for (let r = 0; r < height!; r++) rows.push(clue(lines[1 + r]));
  for (let c = 0; c < width!; c++) cols.push(clue(lines[1 + height! + c]));
  return { width: width!, height: height!, rows, cols };
}

function getRow(grid: Int8Array, p: Puzzle, r: number): Int8Array {
  const out = new Int8Array(p.width);
  for (let c = 0; c < p.width; c++) out[c] = grid[r * p.width + c]!;
  return out;
}

function getCol(grid: Int8Array, p: Puzzle, c: number): Int8Array {
  const out = new Int8Array(p.height);
  for (let r = 0; r < p.height; r++) out[r] = grid[r * p.width + c]!;
  return out;
}

// Propagate forced cells to a fixed point. Returns 'solved',
// 'stuck' or 'contradiction'. Mutates grid.
function propagate(grid: Int8Array, p: Puzzle): string {
  const rowDirty: boolean[] = new Array(p.height).fill(true);
  const colDirty: boolean[] = new Array(p.width).fill(true);
  let unknown = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) unknown++;
  for (;;) {
    let changed = false;
    for (let r = 0; r < p.height; r++) {
      if (!rowDirty[r]) continue;
      rowDirty[r] = false;
      const opts = lineOptions(getRow(grid, p, r), p.rows[r]!);
      if (opts === null) return 'contradiction';
      for (let c = 0; c < p.width; c++) {
        const idx = r * p.width + c;
        if (grid[idx] !== UNKNOWN) continue;
        if (opts.fill[c] && !opts.empty[c]) {
          grid[idx] = FILLED;
          unknown--;
          colDirty[c] = true;
          changed = true;
        } else if (opts.empty[c] && !opts.fill[c]) {
          grid[idx] = EMPTY;
          unknown--;
          colDirty[c] = true;
          changed = true;
        }
      }
    }
    for (let c = 0; c < p.width; c++) {
      if (!colDirty[c]) continue;
      colDirty[c] = false;
      const opts = lineOptions(getCol(grid, p, c), p.cols[c]!);
      if (opts === null) return 'contradiction';
      for (let r = 0; r < p.height; r++) {
        const idx = r * p.width + c;
        if (grid[idx] !== UNKNOWN) continue;
        if (opts.fill[r] && !opts.empty[r]) {
          grid[idx] = FILLED;
          unknown--;
          rowDirty[r] = true;
          changed = true;
        } else if (opts.empty[r] && !opts.fill[r]) {
          grid[idx] = EMPTY;
          unknown--;
          rowDirty[r] = true;
          changed = true;
        }
      }
    }
    if (unknown === 0) return 'solved';
    if (!changed) return 'stuck';
  }
}

type Budget = { nodes: number };

function dfs(
  grid: Int8Array,
  p: Puzzle,
  budget: Budget,
): Int8Array | null {
  if (budget.nodes <= 0) return null;
  budget.nodes--;
  const status = propagate(grid, p);
  if (status === 'solved') return grid;
  if (status === 'contradiction') return null;

  // Branching: pick the unsolved line with the fewest completions (capped
  // at 9) and branch on all of them. A capped list can in principle miss
  // the true completion, in which case this puzzle is given up (its grid
  // is still written in the stated format, worth 0 for that instance) —
  // the trade-off keeps the whole set inside the wall budget.
  let best: { isRow: boolean; idx: number; comps: Int8Array[] } | null = null;
  for (let r = 0; r < p.height; r++) {
    const line = getRow(grid, p, r);
    let hasUnknown = false;
    for (let c = 0; c < p.width; c++) {
      if (line[c] === UNKNOWN) {
        hasUnknown = true;
        break;
      }
    }
    if (!hasUnknown) continue;
    const comps = lineCompletions(line, p.rows[r]!, 9);
    if (comps.length < 2) continue;
    if (best === null || comps.length < best.comps.length) {
      best = { isRow: true, idx: r, comps };
      if (comps.length === 2) break;
    }
  }
  if (best === null) {
    for (let c = 0; c < p.width; c++) {
      const line = getCol(grid, p, c);
      let hasUnknown = false;
      for (let r = 0; r < p.height; r++) {
        if (line[r] === UNKNOWN) {
          hasUnknown = true;
          break;
        }
      }
      if (!hasUnknown) continue;
      const comps = lineCompletions(line, p.cols[c]!, 9);
      if (comps.length < 2) continue;
      if (best === null || comps.length < best.comps.length) {
        best = { isRow: false, idx: c, comps };
        if (comps.length === 2) break;
      }
    }
  }
  if (best === null) return null;

  for (const comp of best.comps) {
    if (budget.nodes <= 0) return null;
    const next = Int8Array.from(grid);
    if (best.isRow) {
      for (let c = 0; c < p.width; c++) next[best.idx * p.width + c] = comp[c]!;
    } else {
      for (let r = 0; r < p.height; r++) next[r * p.width + best.idx] = comp[r]!;
    }
    const solved = dfs(next, p, budget);
    if (solved !== null) return solved;
  }
  return null;
}

function solvePuzzle(p: Puzzle): Int8Array {
  const cells = p.width * p.height;
  // Node budget scales with size; work-counted, never clock-counted.
  const nodeCap = cells <= 900 ? 60000 : cells <= 2500 ? 30000 : 15000;
  const grid = new Int8Array(cells).fill(UNKNOWN);
  const solved = dfs(grid, p, { nodes: nodeCap });
  const out = solved ?? grid;
  // Any unknown left becomes empty: the grid stays in the stated format
  // (answered, 0 points for that instance) instead of missing output.
  for (let i = 0; i < out.length; i++) if (out[i] === UNKNOWN) out[i] = EMPTY;
  return out;
}

// ---------- main ----------

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const puzzle = parsePuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  const grid = solvePuzzle(puzzle);
  const lines: string[] = [];
  for (let r = 0; r < puzzle.height; r++) {
    let row = '';
    for (let c = 0; c < puzzle.width; c++) {
      row += grid[r * puzzle.width + c] === FILLED ? '#' : '.';
    }
    lines.push(row);
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), lines.join('\n') + '\n');
}
