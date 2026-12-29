const { test } = require("node:test");
const assert = require("node:assert/strict");
const { open } = require("../src/languages");
const { advice } = require("../src/panel");
const py = (b) => "def f(a,n):\n    " + b.replaceAll("\n", "\n    ");
const java = (b) => "class Demo { int f(int[] a,int n){" + b + " return -1;} }";
const js = (b) => "function f(a,n){" + b + "}";
const fib = "def f(n):\n    if n < 2: return n\n    return f(n-1)+f(n-2)";
const search =
  "int l=0,r=n-1;while(l<=r){int m=l+(r-l)/2;if(a[m]==n)return m;if(a[m]<n)l=m+1;else r=m-1;}";
const cases = [
  [
    "two sum",
    "python",
    py(
      "seen = {}\nfor i,x in enumerate(a):\n    if n-x in seen: return [seen[n-x],i]\n    seen[x]=i",
    ),
    "n",
    "n",
  ],
  [
    "set",
    "python",
    py("seen=set(a)\nfor x in a:\n    if x in seen: return True"),
    "n",
    "n",
  ],
  [
    "list",
    "python",
    py(
      "seen=[]\nfor x in a:\n    if x in seen: return True\n    seen.append(x)",
    ),
    "n^2",
    "n",
  ],
  [
    "set parameter",
    "python",
    "def f(a,seen: set[int]):\n    for x in a:\n        if x in seen: return x",
    "n",
    "1",
  ],
  [
    "receiver",
    "python",
    "class S:\n    def add(self,x):\n        self.items.add(x)",
    "1",
    "1",
  ],
  [
    "hash set",
    "java",
    java(
      "Set<Integer> seen=new HashSet<>();for(int x:a){if(seen.contains(x))return x;seen.add(x);}",
    ),
    "n",
    "n",
  ],
  [
    "hash map",
    "java",
    java(
      "Map<Integer,Integer> seen=new HashMap<>();for(int x:a){if(seen.containsKey(x))return x;seen.put(x,x);}",
    ),
    "n",
    "n",
  ],
  [
    "tree set",
    "java",
    java(
      "TreeSet<Integer> s=new TreeSet<>();for(int x:a){if(s.contains(x))return x;s.add(x);}",
    ),
    "n log n",
    "n",
  ],
  [
    "hash count",
    "cpp",
    "int f(const std::unordered_set<int>& s,int n){for(int i=0;i<n;i++) if(s.count(i))return i;return 0;}",
    "n",
    "1",
  ],
  ["product", "python", py("for i in range(n*n): pass"), "n^2", "1"],
  ["power", "python", py("for i in range(n**3): pass"), "n^3", "1"],
  [
    "polynomial",
    "javascript",
    js("for(let i=0;i<n;i++)for(let j=0;j<i*i;j++) a.push(j)"),
    "n^3",
    "n^3",
  ],
  ["product Java", "java", java("for(int i=0;i<n*n;i++){}"), "n^2", "1"],
  ["cache", "python", "@lru_cache(maxsize=None)\n" + fib, "n", "n"],
  ["cache short", "python", "@functools.cache\n" + fib, "n", "n"],
  ["bounded", "python", "@lru_cache(maxsize=1)\n" + fib, "?", "?"],
  ["uncached", "python", fib, "2^n", "n"],
  [
    "binary",
    "python",
    py(
      "l, r = 0, len(a)-1\nwhile l <= r:\n    m=(l+r)//2\n    if a[m]==n: return m\n    if a[m]<n: l=m+1\n    else: r=m-1",
    ),
    "log n",
    "1",
  ],
  ["binary Java", "java", java(search), "log n", "1"],
  [
    "binary C++",
    "cpp",
    "int f(int* a,int n){" + search + "return -1;}",
    "log n",
    "1",
  ],
  [
    "binary JS",
    "javascript",
    js(
      "let l=0,r=a.length-1;while(l<=r){const m=Math.floor((l+r)/2);if(a[m]<n)l=m+1;else r=m-1;}",
    ),
    "log n",
    "1",
  ],
  [
    "two pointers",
    "python",
    py("l,r=0,len(a)-1\nwhile l<r:\n    if a[l]<n: l+=1\n    else: r-=1"),
    "n",
    "1",
  ],
  [
    "two pointers JS",
    "javascript",
    js("let i=0,j=n-1;while(i<j){if(a[i]) i++;else j--;}"),
    "n",
    "1",
  ],
  ["stalled", "javascript", js("let i=0;while(i<n){if(a[i])i++;}"), "?", "?"],
  ["wrong direction", "python", py("i=0\nwhile i<n: i-=1"), "?", "?"],
  [
    "fake midpoint",
    "python",
    py("while l<r:\n    m=l+1\n    if a[m]: l=m+1\n    else: r=m-1"),
    "?",
    "?",
  ],
  ["print", "python", py("for x in a: print(x)"), "n", "1"],
  ["log", "javascript", js("for(const x of a)console.log(x)"), "n", "1"],
  ["reduce", "javascript", js("return a.reduce((sum,x)=>sum+x,0)"), "n", "1"],
  [
    "copy reduce",
    "javascript",
    js("return a.reduce((s,x)=>[...s,x],[])"),
    "n^2",
    "n",
  ],
  ["unknown callback", "javascript", js("return a.reduce(cb,0)"), "?", "?"],
  ["counter reset", "javascript", js("while(i<n){i++;i=0;}"), "?", "?"],
];
for (const [title, lang, source, time, space] of cases)
  test(title, async () => {
    const f = await open(source, lang);
    try {
      const r = f.at(f.offsets()[0]);
      const fmt = (v) => (v === "?" ? v : "O(" + v + ")");
      assert.deepEqual([r.time, r.space], [fmt(time), fmt(space)]);
      if (
        ["two sum", "hash set", "set", "cache", "cache short"].includes(title)
      )
        assert.equal(advice(r, false), "");
    } finally {
      f.dispose();
    }
  });
for (const [name, lang, code, expected] of [
  [
    "conflicting branch",
    "python",
    py("s=set()\nif n: s=[]\nfor x in a:\n    if x in s: return x"),
    "?",
  ],
  [
    "reassigned list",
    "python",
    py("s=set()\ns=[]\nfor x in a:\n    if x in s: return x"),
    "O(n^2)",
  ],
  [
    "unknown Java interface",
    "java",
    "class A {boolean f(Set<Integer> vals, int x){return vals.contains(x);}}",
    "?",
  ],
  ["unresolved range", "python", py("for x in range(0,n,n): pass"), "?"],
  [
    "membership list Java",
    "java",
    java(
      "List<Integer> vals=new ArrayList<>(); for(int i:a) if(vals.contains(i))return i;",
    ),
    "O(n^2)",
  ],
  [
    "elif",
    "python",
    py(
      "l,r=0,len(a)-1\nwhile l<=r:\n    m=(l+r)//2\n    if a[m]==n: return m\n    elif a[m]>n: r=m-1\n    else: l=m+1",
    ),
    "O(log n)",
  ],
  [
    "unknown while call",
    "python",
    py("i=0\nwhile i<n:\n    mystery(i)\n    i+=1"),
    "?",
  ],
  [
    "unknown callback inside reduce",
    "typescript",
    js("return a.reduce((p,x)=>unknown(p,x),0)"),
    "?",
  ],
  [
    "unresolved non-shrinking midpoint",
    "javascript",
    js("while(i<=j){let k=(i+j)>>1;if(a[k])i=k;else j=k;}"),
    "?",
  ],
  ["constant product", "python", py("for i in range(2*10): pass"), "O(1)"],
  [
    "nested reduction",
    "javascript",
    js("return a.reduce((s,x)=>s+a.filter(y=>x===y).length,0)"),
    "O(n^2)",
  ],
])
  test(name, async () => {
    const f = await open(code, lang);
    try {
      assert.equal(f.at(f.offsets()[0]).time, expected);
    } finally {
      f.dispose();
    }
  });
