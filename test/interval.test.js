const { test } = require("node:test");
const assert = require("node:assert/strict");
const { open } = require("../src/languages");
const cases = [
  [
    "javascript",
    "function reverse(a){let i=0,j=a.length-1;while(i<j){const t=a[i];a[i]=a[j];a[j]=t;i++;j--;}}",
    "n",
    "1",
  ],
  [
    "javascript",
    "function copy(a,b,n){let i=0;while(i<n){b[i]=a[i];i++;}}",
    "n",
    "?",
  ],
  [
    "cpp",
    "void f(const std::vector<int>& a){std::unordered_map<int,int> m{};for(int x:a)m[x]++;}",
    "n",
    "n",
  ],

  [
    "python",
    "def solve(a,t):\n    l,r=0,len(a)-1\n    while l<r:\n        s=a[l]+a[r]\n        if s==t:return [l+1,r+1]\n        elif s<t:l+=1\n        else:r-=1",
    "n",
    "1",
  ],
  [
    "python",
    "def solve(h):\n    left,right=0,len(h)-1\n    best=0\n    while left<right:\n        best=max(best,min(h[left],h[right])*(right-left))\n        if h[left]<h[right]:left+=1\n        else:right-=1\n    return best",
    "n",
    "1",
  ],
  [
    "python",
    "def reverse(s):\n    l,r=0,len(s)-1\n    while l<r:\n        s[l],s[r]=s[r],s[l]\n        l+=1\n        r-=1",
    "n",
    "1",
  ],
  [
    "cpp",
    "void reverse(std::vector<char>& a){int l=0,r=a.size()-1;while(l<r){std::swap(a[l],a[r]);l++;r--;}}",
    "n",
    "1",
  ],
  [
    "java",
    "class A{void reverse(char[] a){int l=0,r=a.length-1;while(l<r){char temp=a[l];a[l]=a[r];a[r]=temp;l++;r--;}}}",
    "n",
    "1",
  ],
  [
    "javascript",
    "function reverse(a){let l=0,r=a.length-1;while(l<r){[a[l],a[r]]=[a[r],a[l]];l++;r--;}}",
    "n",
    "1",
  ],
  [
    "typescript",
    "function area(h:number[]){let l=0,r=h.length-1,answer=0;while(l<r){const w=r-l;answer=Math.max(answer,w*Math.min(h[l],h[r]));if(h[l]>h[r])r--;else l++;}return answer}",
    "n",
    "1",
  ],
  ["javascript", "function f(l,r){while(l<r){let t=(l=0);l++}}", "?", "?"],
  [
    "javascript",
    "function f(l,r){while(l<r){if(l--<r)l++;else r--}}",
    "?",
    "?",
  ],
  [
    "python",
    "def f(l,r):\n    while l<r:\n        a,l=1,0\n        l+=1",
    "?",
    "?",
  ],
  [
    "python",
    "def f(a,l,r):\n    while l<r:\n        tmp=a[l]\n        if tmp:r-=1",
    "?",
    "?",
  ],
  [
    "java",
    "class S{void f(int l,int r){while(l<r){int t=0;r=t;l++;}}}",
    "?",
    "?",
  ],
  [
    "typescript",
    "function f(a,l,r){while(l<r){let m=Math.floor((l+r)/2);m=l;l=m+1;}}",
    "?",
    "?",
  ],
  [
    "python",
    "class Cache:\n    def __init__(self):\n        self.cache = {}\n    def has(self,key):\n        return key in self.cache",
    "1",
    "1",
  ],
  [
    "python",
    "class Cache:\n    def __init__(self):\n        self.cache = []\n    def has(self,key):\n        return key in self.cache",
    "n",
    "1",
  ],
  [
    "python",
    "class C:\n    def has(self,k):\n        return k in self.cache",
    "?",
    "?",
  ],
  [
    "python",
    "class C:\n    cache: dict[str, int]\n    def has(self,key):\n        return key in self.cache",
    "1",
    "1",
  ],
  [
    "python",
    'def vowels(s):\n    k=0\n    for ch in s:\n        if ch in "aeiou": k+=1\n    return k',
    "n",
    "1",
  ],
  ["python", 'def f(a):\n    return [x for x in a if x not in "[]"]', "n", "n"],
  [
    "cpp",
    "void f(const std::vector<int>& a){std::unordered_map<int,int> m;for(int i=0;i<a.size();i++){m[a[i]]=i;}}",
    "n",
    "n",
  ],
  [
    "cpp",
    "void f(const std::vector<int>& a){std::map<int,int> m;for(auto x:a){m[x]=1;}}",
    "n log n",
    "n",
  ],
  [
    "cpp",
    "void f(std::vector<int>& a){for(int i=0;i<a.size();i++)a[i]=0;}",
    "n",
    "1",
  ],
];
for (const [lang, code, time, space] of cases)
  test(lang + " " + code, async () => {
    const f = await open(code, lang);
    try {
      const r = f.at(f.offsets().at(-1));
      const fmt = (x) => (x === "?" ? x : "O(" + x + ")");
      assert.deepEqual([r.time, r.space], [fmt(time), fmt(space)]);
    } finally {
      f.dispose();
    }
  });
