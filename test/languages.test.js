const { test } = require("node:test");
const assert = require("node:assert/strict");
const { open } = require("../src/languages");
const fs = require("node:fs");
for (const [lang, file, results] of [
  [
    "python",
    "demo.py",
    [
      ["pairs", "n^2", "n^2"],
      ["running_total", "n", "1"],
      ["two_sum", "n", "n"],
    ],
  ],
  [
    "cpp",
    "demo.cpp",
    [
      ["powers", "log n", "1"],
      ["doubles", "n", "n"],
    ],
  ],
  [
    "java",
    "Demo.java",
    [
      ["doubles", "n", "n"],
      ["overlap", "n^2", "1"],
    ],
  ],
])
  test(lang + " demo", async () => {
    const f = await open(fs.readFileSync("examples/" + file, "utf8"), lang);
    try {
      assert.deepEqual(
        f.offsets().map((i) => {
          const r = f.at(i);
          return [r.name, r.time, r.space];
        }),
        results.map(([name, a, b]) => [name, "O(" + a + ")", "O(" + b + ")"]),
      );
    } finally {
      f.dispose();
    }
  });
for (const [lang, code, time, space] of [
  ["python", 'def f(a):\n    # for x in a:\n    return "for x in a"', "1", "1"],
  ["python", "def f(a):\n    return [x for x in a if x in a]", "n^2", "n"],
  [
    "python",
    "def f(a):\n    for i in range(10):\n        a.append(i)",
    "1",
    "1",
  ],
  [
    "python",
    "def f(a):\n    for x in a:\n        for y in a:\n            a.append(y)",
    "n^2",
    "n^2",
  ],
  ["python", "def f(a):\n    while a:\n        a.pop()", "?", "?"],
  ["python", "def f(a):\n    return sorted(a)", "n log n", "n"],
  ["cpp", "void f(int n){ for(int i=n;i>0;i/=2){} }", "log n", "1"],
  [
    "cpp",
    "void f(int n){ for(int i=0;i<n;i++)for(int j=0;j<n;j++) x++; }",
    "n^2",
    "1",
  ],
  ["cpp", "void f(int n){ for(;;){} }", "?", "?"],
  ["cpp", "void f(int n){std::vector<int> v(n);}", "n", "n"],
  [
    "java",
    "class X{ void f(int n){ int[][] a=new int[n][n]; } }",
    "n^2",
    "n^2",
  ],
  ["java", "class X{ void f(int n){ for(int i=1;i<n;i*=2){} } }", "log n", "1"],
  ["java", "class X{ void f(int n){ other(n); } }", "?", "?"],
  ["java", "class X{ void f(int n){ for(int i=0;i<5;i++){} } }", "1", "1"],
])
  test(code, async () => {
    const f = await open(code, lang);
    try {
      const r = f.at(code.indexOf("f("));
      const fmt = (x) => (x === "?" ? x : "O(" + x + ")");
      assert.deepEqual([r.time, r.space], [fmt(time), fmt(space)]);
    } finally {
      f.dispose();
    }
  });
