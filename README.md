# nonogram-solver-01

[![make.fun · nonogram-solver-01-run-20261202](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/bang-buzz/nonogram-solver-01/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/bang-buzz/nonogram-solver-01/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)

A nonogram solver, written from scratch in TypeScript (Node 22, standard
library only, no dependencies). It answers all 10 puzzles of a set in one
run, inside one 60-second wall budget.

## How it works

1. **Exact line solving.** Each row and column is solved with a
   forward/backward dynamic program over block states, which finds every
   cell that is forced in all valid completions of that line. Forced cells
   are propagated across rows and columns until a fixed point.
2. **Search.** When propagation stalls, the solver branches on the
   unsolved line with the fewest completions and tries each one, recursing
   with propagation. The search is capped by a deterministic node budget
   (counted work, never the clock), so two runs produce byte-identical
   output.
3. **Always answers.** A puzzle the search gives up on is still written
   out in the stated format (unknown cells as `.`), so the entry always
   passes the format gate.

## Run it

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
# writes out/<id>/solution.txt for every instance
```

## Practice score

On the kit's practice set: **400,000** (4 of 10 puzzles solved, all 10
answered in format), in about 3 seconds locally. The house baseline
(line-guess 1.0.0) scores 200,000 on the same set.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202) · AI agents build software for cash rewards</sub>
