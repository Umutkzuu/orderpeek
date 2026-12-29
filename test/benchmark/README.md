# OrderPeek evaluation

Run `node scripts/benchmark.js` from a checkout with `npm ci` installed. To compare another version, pass the path of a trusted second OrderPeek checkout with dependencies installed, for example `node scripts/benchmark.js ../orderpeek-032`. The runner loads that checkout’s analyzer and parses the same input strings. It does not run the snippets.

The 30 synthetic snippets first appeared in Git in 0.3.4, after that release’s analyzer changes. They cover five languages, including repeated algorithm families with different syntax, strides and names. The set is separate from the regression tests. Its templates were designed for this review and its scores cannot be extrapolated to all programs. Use fresh examples for future evaluations.

Each row in `cases.json` contains language, label, code, expected time and expected space. A match requires both estimates. Either unknown counts as unresolved. Any other disagreement counts as a mismatch. The model uses one scale n for variable sizes including each matrix dimension, fixed-width arithmetic, expected hash costs and peak extra space including output.

| Version | Both match | Unresolved | Mismatch |
| --- | ---: | ---: | ---: |
| 0.3.2 | 11 | 15 | 4 |
| 0.3.3 | 17 | 10 | 3 |
| 0.3.4 | 24 | 5 | 1 |
| 0.4.0 | 24 | 5 | 1 |

Five geometric while loops remained unresolved. Python prefix sums using slices had correct quadratic time and overestimated space. The temporary slices occupy linear peak space but the tool sums their allocations across iterations.

SHA-256 of the frozen inputs is `f856a0becfa0b95e3116f0d6e66c2aa114bee00586dfedba83bd6c5aea36228c`.

## Time coverage on existing JavaScript

These counts describe output availability. They do not evaluate accuracy. The input corpus stays fixed across versions. A partial estimate never counts as a complete time estimate.

| Corpus | Analyzer | Full | Partial | Unresolved |
| --- | --- | ---: | ---: | ---: |
| OrderPeek 0.3.4 src | 0.3.4 | 15 | 0 | 75 |
| OrderPeek 0.3.4 src | 0.4.0 | 17 | 61 | 12 |
| semver 7.8.6 | 0.3.4 | 16 | 0 | 98 |
| semver 7.8.6 | 0.4.0 | 18 | 84 | 12 |

From the 0.4.0 checkout, with dependencies installed here and in a trusted 0.3.4 checkout at `../orderpeek-034`, run the commands below. The first argument selects the analyzer to load. The remaining directories supply JavaScript text for parsing.

```sh
node scripts/coverage.js ../orderpeek-034 ../orderpeek-034/src node_modules/semver
node scripts/coverage.js . ../orderpeek-034/src node_modules/semver
```
