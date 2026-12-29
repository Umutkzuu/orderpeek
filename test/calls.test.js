"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { open } = require("../src/languages");
const { render } = require("../src/panel");
const { timeLabel } = require("../src/calls");
const { snapshot } = require("../scripts/compare");
async function read(language, text, tr = false) {
  const f = await open(text, language);
  try {
    return f.at(f.offsets().at(-1), tr);
  } finally {
    f.dispose();
  }
}
for (const [lang, text, time, space] of [
  [
    "javascript",
    "function scan(a){for(const x of a) n++} function main(a){for(const y of a)scan(a)}",
    "O(n^2)",
    "O(1)",
  ],
  [
    "typescript",
    "const scan=(a:number[])=>a.includes(9); function main(a:number[]){return scan(a)}",
    "O(n)",
    "O(1)",
  ],
  [
    "typescript",
    "class A { scan(a:string[]){return a.includes('x')} main(a:string[]){return this.scan(a)} }",
    "O(n)",
    "O(1)",
  ],
  [
    "javascript",
    "function twice(x){return x*2} function run(a){return a.map(twice)}",
    "O(n)",
    "O(n)",
  ],
  [
    "javascript",
    "function sort(a){return 3} function run(a){return sort(a)}",
    "O(1)",
    "O(1)",
  ],
  [
    "python",
    "def scan(a): return sum(a)\ndef run(a):\n    for x in a: scan(a)",
    "O(n^2)",
    "O(1)",
  ],
  [
    "python",
    "class X:\n    def clone(self,x): return sorted(x)\n    def f(self,a): return self.clone(a)",
    "O(n log n)",
    "O(n)",
  ],
  [
    "python",
    "def sorted(a): return 1\ndef run(a): return sorted(a)",
    "O(1)",
    "O(1)",
  ],
  [
    "python",
    "def a(x): return sorted(x)\ndef b(x):return a(x)\ndef c(x):return b(x)",
    "O(n log n)",
    "O(n)",
  ],
  [
    "java",
    "class A{int scan(int n){return 2;}} class B{int scan(int n){for(int i=0;i<n;i++){}return 1;}int main(int n){return this.scan(n);}}",
    "O(n)",
    "O(1)",
  ],
  [
    "cpp",
    "void scan(int n){for(int i=0;i<n;i++){}} void run(int n){for(int j=0;j<n;j++) scan(n);}",
    "O(n^2)",
    "O(1)",
  ],
  [
    "javascript",
    "function copy(a){return a.slice()} function use(a){for(let x of a)copy(a)}",
    "O(n^2)",
    "?",
  ],
  [
    "javascript",
    "function rec(n){if(n<2)return 0;return rec(n-1)}function f(n){return rec(n)}",
    "O(n)",
    "O(n)",
  ],
  [
    "python",
    "def f(a):\n    p=[]\n    for x in a: heapq.heappush(p,x)",
    "O(n log n)",
    "O(n)",
  ],
  [
    "python",
    "def f(a):\n    p=[]\n    for x in a: p.insert(0,x)",
    "O(n^2)",
    "O(n)",
  ],
  ["python", "def f(a):\n    heapq.heapify(a)", "O(n)", "O(1)"],
  [
    "java",
    "class S{void f(int[] a){Queue<Integer> p=new PriorityQueue<>();for(int n:a)p.add(n);}}",
    "O(n log n)",
    "O(n)",
  ],
  [
    "java",
    "class S{int f(PriorityQueue<Integer> q){return q.poll();}}",
    "O(log n)",
    "O(1)",
  ],
  [
    "java",
    "class S{boolean f(PriorityQueue<Integer> q,int n){return q.contains(n);}}",
    "O(n)",
    "O(1)",
  ],
  [
    "cpp",
    "void f(std::vector<int>& a){std::priority_queue<int> p;for(auto n:a)p.push(n);}",
    "O(n log n)",
    "O(n)",
  ],
])
  test(lang + " · " + text, async () => {
    const r = await read(lang, text);
    assert.deepEqual([r.time, r.space], [time, space]);
  });
for (const [lang, text] of [
  ["python", "def g(a):return sum(a)\ndef f(a,g):return g(a)"],
  ["python", "def g(a):return sum(a)\ndef f(a):return other.g(a)"],
  ["python", "def g(a):return sum(a)\ndef f(a):return g(a*a)"],
  [
    "javascript",
    "function g(a){return a.slice()} function f(a,g){return g(a)}",
  ],
  [
    "javascript",
    "function g(a){return a.slice()} function f(a){return other.g(a)}",
  ],
  ["javascript", "function g(a){return a.slice()} function f(a){return g()}"],
  ["javascript", "function f(a){return h(a)} function h(a){return f(a)}"],
  ["python", "def f(x):return g(x)\ndef g(x):return f(x)"],
  [
    "java",
    "class S{int g(int n){return n;}int g(long n){return 1;}int f(int n){return g(n);}}",
  ],
  ["cpp", "void g(int n){}void g(long n){}void f(int n){g(n);}"],
])
  test("excluded · " + text, async () => {
    const r = await read(lang, text);
    assert.deepEqual([r.time, r.space, r.partialTime], ["?", "?", "O(1)"]);
    assert.ok(r.excluded.length);
  });
const sample =
  "function row(a){for(const x of a) foo(x)} function run(a){for(const y of a) row(a)}";
test("propagates exclusions and separates partial cost in both languages", async () => {
  const f = await open(sample, "javascript");
  try {
    for (const tr of [true, false]) {
      const r = f.at(f.offsets().at(-1), tr);
      assert.deepEqual(
        [r.time, r.partialTime, r.space, r.excluded],
        ["?", "O(n^2)", "?", ["foo"]],
      );
      assert.match(r.notes[1].reason, tr ? /Yerel çağrı/ : /Local call/);
      assert.equal(
        timeLabel(r, tr),
        tr ? "O(n^2) (foo() hariç)" : "O(n^2) (excluding foo())",
      );
      const html = render(r, "", tr, true, "test");
      assert.ok(html.includes(timeLabel(r, tr)));
      assert.match(html, /id="answer" hidden/);
      assert.match(html, /<div hidden>/);
    }
  } finally {
    f.dispose();
  }
  assert.deepEqual((await snapshot(sample, "javascript")).get("run"), [
    "O(n^2) (excluding foo())",
    "?",
  ]);
});
test("escape unknown calls and do not leak source syntax into PR reports", async () => {
  const r = await read("javascript", 'function f(a){a["<img>"](a)}');
  assert.ok(!render(r, "", false, false, "test").includes("<img>"));
  assert.equal(timeLabel(r, false, true), "O(1) (excluding some calls)");
});
test("no partial on unbounded loops or recursion", async () => {
  for (const code of [
    "function f(a){foo(a);while(a)foo(a)}",
    "function f(n){if(n<2)return 1;foo(n);return f(n-1)}",
  ]) {
    const r = await read("javascript", code);
    assert.deepEqual([r.time, r.partialTime], ["?", undefined]);
  }
});
test("deep call chains stop within the analysis budget", async () => {
  const r = await read(
    "javascript",
    Array.from(
      { length: 80 },
      (_, i) =>
        "function f" +
        i +
        "(n){return " +
        (i ? "f" + (i - 1) + "(n)" : "n") +
        "}",
    ).join("\n"),
  );
  assert.equal(r.time, "?");
  assert.equal(r.excluded.length, 1);
});
test("Python sorted includes key evaluation once per element", async () => {
  const r = await read(
    "python",
    "def rank(row):return sum(row)\ndef f(rows):return sorted(rows,key=rank)",
  );
  assert.equal(r.time, "O(n^2)");
  const other = await read(
    "python",
    "def f(rows):return sorted(rows,key=external)",
  );
  assert.deepEqual(
    [other.time, other.partialTime, other.excluded],
    ["?", "O(n log n)", ["external"]],
  );
});
test("C++ initializers do not shadow the called function", async () => {
  const r = await read(
    "cpp",
    "int read(int n){for(int i=0;i<n;i++){}return 1;} int main(int n){int k=read(n);return k;}",
  );
  assert.equal(r.time, "O(n)");
});
test("mutation through wrappers inside loops keeps space open", async () => {
  const r = await read(
    "javascript",
    "function add(xs){xs.push(1)} function wrap(xs){add(xs)} function f(a){let b=[];for(let x of a)wrap(b)}",
  );
  assert.deepEqual([r.time, r.space], ["O(n)", "?"]);
});
