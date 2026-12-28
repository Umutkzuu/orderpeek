const { test } = require("node:test");
const assert = require("node:assert/strict");
const { open } = require("../src/languages");
for (const [lang, code, time, space] of [
  [
    "python",
    "def f(n):\n    if n <= 1: return n\n    return f(n-1)+f(n-2)",
    "O(2^n)",
    "O(n)",
  ],
  [
    "python",
    "def f(n):\n    if n <= 1: return n\n    return f(n//2)",
    "O(log n)",
    "O(log n)",
  ],
  ["cpp", "int f(int n){if(n<=1)return n;return n*f(n-1);}", "O(n)", "O(n)"],
  [
    "java",
    "class X{int f(int n){if(n<=1)return n;return f(n/2);}}",
    "O(log n)",
    "O(log n)",
  ],
  [
    "typescript",
    "function f(n:number):number{if(n<=1)return n;return n*f(n-1);}",
    "O(n)",
    "O(n)",
  ],
  [
    "javascript",
    "function f(n){if(n<=1)return n;return f(Math.floor(n/2));}",
    "O(log n)",
    "O(log n)",
  ],
  [
    "javascript",
    "function f(n){if(n<=1)return n;return f(n-1)+f(n-2);}",
    "O(2^n)",
    "O(n)",
  ],
  [
    "javascript",
    "function f(n){if(n<=1)return n;for(let i=0;i<n;i++)f(n-1);}",
    "?",
    "?",
  ],
  ["python", "def f(n):\n    return f(n-1)", "?", "?"],
])
  test(lang + " " + code, async () => {
    const f = await open(code, lang);
    try {
      const r = f.at(code.indexOf("f("));
      assert.deepEqual([r.time, r.space], [time, space]);
    } finally {
      f.dispose();
    }
  });
