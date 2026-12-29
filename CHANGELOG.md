# Changelog

## 0.4.0

- Follow direct same-file calls in all five languages and account for repeated calls inside loops.
- Show partial time estimates with excluded calls in the editor, practice panel and pull request report. Keep unresolved totals out of charts.
- Centralize built-in costs and recognize Python heap operations, list insertion, Java PriorityQueue and C++ priority_queue.
- Compare estimates against operation counts on development fixtures. Workspace code stays unexecuted.

## 0.3.4

- Follow temporary assignments and element swaps through two-pointer loops. Detect writes that invalidate progress.
- Recognize Python dictionary fields and fixed strings. Leave unresolved instance fields open.
- Account for potential insertions through C++ map subscripts and distinguish tree from hash access.
- Include a separate reproducible evaluation and notes on the analysis rules.

## 0.3.3

- Restore nested matrix bounds, member access, integer casts and division by a positive constant in loop bounds.
- Use declared array dimensions for allocation costs. An index inside a Java initializer no longer adds an extra traversal.
- Restore strict mode in both analyzers.
