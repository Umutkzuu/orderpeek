const { test } = require("node:test");
const assert = require("node:assert/strict");
const { open } = require("../src/languages");
const { span } = require("../src/bounds");
const cases = [
  [
    "python",
    "def f(g):\n    for i in range(len(g)):\n        for j in range(len(g[0])): print(g[i][j])",
    "n^2",
    "1",
  ],
  [
    "javascript",
    "function f(g){for(let i=0;i<g.length;i++)for(let j=0;j<g[0].length;j++) console.log(g[i][j])}",
    "n^2",
    "1",
  ],
  [
    "java",
    "class A{int f(int[][] g){int z=0;for(int i=0;i<g.length;++i)for(int j=0;j<g[i].length;j++)z+=g[i][j];return z;}}",
    "n^2",
    "1",
  ],
  ["python", "def f(s):\n    for i in range(len(s)//2): pass", "n", "1"],
  [
    "python",
    "class A:\n    def f(self):\n        for i in range(len(self.items)): pass",
    "n",
    "1",
  ],
  [
    "cpp",
    "void f(const std::vector<int>& a){for(int i=0;i<(int)a.size();++i){} }",
    "n",
    "1",
  ],
  [
    "java",
    "class A {int[] f(int[] a,int t){Map<Integer,Integer> m=new HashMap<>();for(int i=0;i<a.length;i++){if(m.containsKey(t-a[i])) return new int[]{m.get(t-a[i]), i}; m.put(a[i],i);}return null;}}",
    "n",
    "n",
  ],
  [
    "java",
    "class A {int[] f(int[] a,int i){return new int[]{a[i],i};}}",
    "1",
    "1",
  ],
  ["java", "class A {int[][] f(int n){return new int[n][n];}}", "n^2", "n^2"],
  ["java", "class A {int[] f(int[] a,int i){return new int[a[i]];}}", "n", "n"],
  [
    "java",
    "class A {int[] f(int[] a){for(int i=0;i<a.length;i++)if(a[i]>0)return new int[]{a[i]};return null;}}",
    "n",
    "1",
  ],
  ["cpp", "void f(int n){int* a=new int[n];delete[] a;}", "n", "n"],
];
for (const [lang, code, time, space] of cases)
  test(lang + " " + code, async () => {
    const f = await open(code, lang);
    try {
      const r = f.at(f.offsets()[0]);
      assert.deepEqual(
        [r.time, r.space],
        ["O(" + time + ")", "O(" + space + ")"],
      );
    } finally {
      f.dispose();
    }
  });
test("compound bounds retain polynomial degree and reject unknown operations", () => {
  for (const expr of [
    "(n+1)*n",
    "len(g[i]) * len(self.rows)",
    "a[0].length**2",
    "(n*n)//4",
  ])
    assert.deepEqual(span("0", expr), [2, 0], expr);
  for (const expr of [
    "n/0",
    "foo(n)",
    "len(a[foo()])",
    "n/m",
    "a[0].length()()",
    "n^2",
  ])
    assert.equal(span("0", expr), undefined, expr);
});
