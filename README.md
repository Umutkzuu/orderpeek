<img src="logo.png" alt="OrderPeek" width="112">

# OrderPeek

**See the cost of a function while you write it.** OrderPeek estimates Big O time and extra space for Python, C++, Java, JavaScript and TypeScript (including JSX and TSX) in VS Code. It runs locally, with no API key, telemetry or execution of your code.

```ts
function pairs(values: number[]) {
  const result: number[][] = [];
  for (const a of values) {
    for (const b of values) {
      result.push([a, b]);
    }
  }
  return result;
}
```

**Why quadratic space?** Each of the n × n iterations appends a pair. Replace the append with a counter increment and space drops to O(1). Time stays quadratic. Try both in the editor and click the status bar to see which lines contribute.

## Follow calls in the same file

```py
def scan(values):
    return sum(values)

def report(values):
    for value in values:
        publish(value, scan(values))
```

OrderPeek follows `scan` into its definition. One linear scan per element costs O(n²). The panel reads **O(n^2) (excluding publish())** because the cost of `publish` is unknown. Total time and space remain unresolved. The chart only plots complete estimates. If the loop count itself is unclear, the time stays **?**.

## A closer look at two-sum

In `examples/demo.py`, the dictionary grows by at most one key per iteration. Each lookup takes constant time on average, giving O(n) expected time and O(n) extra space. The two curves overlap because they share a growth rate.

<img src="media/panel.png" width="390" alt="OrderPeek panel for Python two_sum showing linear expected time, linear space and a per-line explanation">

## Get started

1. In VS Code 1.90 or newer, search Extensions for `@id:Umut-btb.orderpeek` or install the **.vsix** from [GitHub Releases](https://github.com/Umutkzuu/orderpeek/releases/latest) using **Extensions: Install from VSIX…**. If you installed a build up to 0.3.0, uninstall `umutkzuu.orderpeek` first to avoid duplicate commands.
2. Put the cursor inside a function. The estimate appears by the header and in the status bar. Hover over the status item for a breakdown.
3. Click the status item or run **OrderPeek: Show Complexity** to keep a side panel open. It follows your cursor. Disable `orderpeek.inline` for a quieter editor.

Move the **n** slider in the panel to compare growth on a shared linear scale. The numbers are values of representative functions, not measured seconds or bytes. For repeated membership scans, look below the line breakdown for a hash set suggestion and its memory tradeoff.

The interface follows VS Code's display language for English and Turkish.

## Practice before revealing the answer

Run **OrderPeek: Toggle LeetCode Practice Mode**. Pick time and space estimates, then reveal the chart and explanation. Practice compares your guesses with the analyzer without grading them. An unresolved estimate is not an incorrect answer. Try the same exercise on `examples/demo.py`, `examples/demo.cpp` and `examples/Demo.java`. Switch functions for another round. Toggle again or close the panel to exit. This works on local solutions without a LeetCode login or integration.

## What the estimate means

| Pattern | Time | Extra space, including output |
| --- | --- | --- |
| Two consecutive scans | O(n) | O(1) |
| Doubling an index up to n | O(log n) | O(1) |
| `a.map(x => x * 2)` | O(n) | O(n) |
| `a.some(x => b.includes(x))` | O(n²) | O(1) |
| `a.sort((x, y) => x - y)` | O(n log n) assumed | ? |
| Python `[x for x in a if x in b]`, both lists | O(n²) | O(n) |
| Guarded factorial with one call on n − 1 | O(n) | O(n) stack |
| One guarded call on floor(n / 2) | O(log n) | O(log n) stack |
| Naive recursive Fibonacci | O(2ⁿ) upper bound | O(n) stack |
| Python Fibonacci with `@cache` or `@lru_cache(maxsize=None)` | O(n) | O(n) |
| Binary search with midpoint and shrinking bounds | O(log n) | O(1) |
| Two inward-moving indices with unit steps | O(n) | O(1) |
| Java HashSet lookups in one loop | O(n) expected | O(1) with an existing set |
| n heap insertions in Python, Java or C++ | O(n log n) | O(n) |
| Unknown call in a known loop | Partial, excluding that call | ? |
| Unresolved recursion | ? | ? |

OrderPeek uses the TypeScript compiler API for JS and TS and local Tree-sitter WebAssembly grammars for Python, C++ and Java. It takes the largest sequential cost and multiplies nested iteration counts. It models full scans, constant-time primitive operations, amortized array appends and average-case hash access. All variable input sizes share one scale **n**. For two independent lists of lengths m and n, the nested scan above is more precisely O(mn).

Space counts output and potential collection growth. Temporary allocations inside loops may be overcounted. This estimate doesn't predict peak heap use. A **?** marks an unresolved cost, such as a loop without a recognizable update, an unknown callback or a syntax error.

This is a syntax-based teaching aid. It cannot prove termination or bounds. Method names assume standard collections. Overloads, getters, string growth, aliasing, loop-body changes to counters, framework behavior and unmodeled syntax can produce incorrect estimates, including O(1). Files over 300,000 characters are skipped.

Recursion templates assume one scalar parameter, a simple base case, constant work per call and no tail-call optimization. They do not prove the guard is effective. While loops, mutual recursion, indirect calls and unfamiliar control flow can remain unresolved. Collection recognition uses local declarations, annotations and simple assignments. Known Python dictionaries and sets, Java hash collections and C++ unordered containers use average-case lookup costs. Untyped Python membership assumes a sequence scan. The tool does not resolve arbitrary aliases or prove types across branches. Standard Fibonacci with a default LRU cache assumes enough capacity for the active working set. Explicit finite cache sizes can remain unresolved.

Loop analysis handles simple products and literal powers of input-sized variables. It assumes unit-cost arithmetic and stable bounds. A recognized while loop needs a shrinking interval on every modeled path that repeats. Other paths may exit early. Array elements and ordinary print/log output are assumed fixed size. Reduce callbacks are analyzed per iteration. Growing accumulators, object copies and user-defined operators can defeat these assumptions. C++ copies, user-defined operators, Java streams and object construction are not fully modeled.

## How the analyzer makes decisions

- `src/builtins.js` groups standard operations by language and collection. Heap pushes and removals take logarithmic time under the usual comparison model. Python list insertion allows for shifting elements.
- `src/bindings.js` indexes same-file functions, including simple JS/TS function variables and methods on the current instance. `src/calls.js` combines a helper's cost with the number of calls. It assumes simple arguments have the same scale n. Overloads, shadowing, computed arguments, indirect calls and cycles can prevent resolution. Repeated calls that might retain allocations can leave space unresolved. Placeholder names and exclusion lists are shortened for display.
- Analysis follows up to 24 active functions and evaluates up to 128 uncached functions per request. A call that exceeds a limit is excluded. A partial result is the cost of modeled work, with no guarantee about total runtime or termination.
- `src/bounds.js` parses a limited arithmetic grammar. Addition takes the larger order, multiplication combines exponents, and division by a positive constant preserves the order. A matrix of m rows and n columns therefore displays O(n²) under the shared-size assumption. Its two-dimensional cost is O(mn).
- `src/interval.js` checks every continuing path through a while loop. Each path must shrink the interval. Returning and breaking leave the loop. Assigning a temporary is allowed, but resetting an endpoint or overwriting the midpoint makes the bound unresolved.
- `src/collections.js` reads simple field declarations and direct assignments in Python constructors. It leaves untyped fields unresolved. Fixed strings have length independent of n. The analysis assumes single-character queries when iterating through a string.
- `src/structured.js` uses the declared array dimensions to estimate storage. C++ map subscripts can insert a missing key, even when reading. The estimate allows for distinct keys and assumes expected constant hash access or logarithmic ordered access.

See the [evaluation inputs and limitations](https://github.com/Umutkzuu/orderpeek/tree/v0.4.0/test/benchmark) for a reproducible comparison. Run `node scripts/benchmark.js` to inspect the results separately from the regression tests.

## Compare a pull request

The **Complexity changes** GitHub Actions workflow compares the base commit to the proposed merge. Open its job summary for before/after estimates. Run it locally with `npm run compare -- HEAD~1 HEAD`. To use it in another repository, copy the workflow, `src/` and `scripts/compare.js` and include the three runtime dependencies from `package.json` in a locked npm project. Installing the editor extension alone does not change your repository.

| File | Function | Time | Space |
| --- | --- | --- | --- |
| demo.py | overlap | O(n^2) → O(n) | O(1) → O(n) |

This example illustrates the report format. Functions match by path, name and occurrence. Renames appear as removals and additions. The comparison covers up to 100 supported changed files, 300,000 bytes and 200 functions per file, and shows up to 200 changed rows. It reads Git blobs without executing the functions.

## Development

Use Node.js 22 or 24 with npm. Open this directory in VS Code and press F5 after installing dependencies to try the included demo.

```sh
npm ci
npm test
npm run package
```

Two development tests count operations on fixed repository fixtures. One counts JavaScript loop iterations. The other counts Python heap comparisons across four input orders and uses Python 3 when available. They are excluded from the VSIX. The extension never runs workspace code.

Contributions are welcome. A small function, its expected costs and the assumptions behind them make a great first issue. For a new analysis rule, add a positive test and a counterexample in `test/analyze.test.js`. Run `node scripts/host.js` to run the VS Code integration test (Linux CI uses Xvfb). Run `npm run format` before opening a pull request.

## Türkçe hızlı başlangıç

Eklentiler bölümünde `@id:Umut-btb.orderpeek` ara veya **Extensions: Install from VSIX…** ile paketi seç. 0.3.0 veya daha eski bir sürüm yüklüyse önce `umutkzuu.orderpeek` eklentisini kaldır. İmleci bir fonksiyona getir. Durum çubuğundaki tahmine tıklayarak satır açıklamalarını aç. Küçük özeti gizlemek için `orderpeek.inline` ayarını kapat.

Analiz yereldir. Kodunu çalıştırmaz veya sunucuya göndermez. Bellek tahminine çıktı dahildir. Tüm değişken girdi boyutları için aynı n kullanılır. Sonuçlar tahminidir. Alıştırma modunda puan verilmez. Hash tablosu aramalarında ortalama maliyet varsayılır. **?** işareti, ilgili maliyetin belirlenemediğini gösterir.

Aynı dosyadaki yardımcı fonksiyonlar çağrıldıkları döngüyle birlikte değerlendirilir. **O(n^2) (publish() hariç)** ifadesi yalnızca hesaplanabilen işi gösterir. `publish` çağrısı toplam maliyeti değiştirebilir. Bu durumda grafikte toplam süre gösterilmez.

Python, C++, Java, JavaScript ve TypeScript desteklenir. Panelde **n** kaydırıcısıyla teorik büyümeyi incele. **OrderPeek: Toggle LeetCode Practice Mode** ile sonucu görmeden önce tahmin yap. Özyinelemede yalnızca basit taban koşullu kalıplar tanınır. PR karşılaştırması GitHub Actions iş özetinde yer alır.

## License

MIT. The TypeScript parser, Tree-sitter runtime and grammar bundle ship with separate licenses. See THIRD_PARTY.txt for grammar notices.
