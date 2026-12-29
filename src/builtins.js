"use strict";
const { one, linear, log } = require("./cost");
const sort = [1, 1];
const operations = {
  constant: { time: one },
  grow: { time: one, growth: one },
  scan: { time: linear },
  copy: { time: linear, growth: linear },
  insert: { time: linear, growth: one },
  sort: { time: sort, workspace: true },
  sorted: { time: sort, growth: linear },
  heapPush: { time: log, growth: one },
  heapPop: { time: log },
  heapify: { time: linear },
};
const tables = {
  js: {
    sort: "sort toSorted",
    scan: "includes indexOf reverse shift",
    copy: "slice concat splice",
    insert: "unshift",
    grow: "push add set",
    constant: "pop has get delete at",
  },
  python: {
    sorted: "sorted",
    sort: "sort",
    heapPush: "heappush",
    heapPop: "heappop heapreplace heappushpop",
    heapify: "heapify",
    grow: "append add",
    insert: "insert",
    scan: "sum count index find reverse any all min max",
    copy: "copy extend list dict set tuple",
    constant:
      "len range enumerate zip reversed get abs int float str bool sqrt floor ceil",
  },
  java: {
    grow: "add put push",
    sort: "sort",
    scan: "indexOf contains reverse",
    copy: "toArray",
    constant: "size length get isEmpty abs sqrt floor ceil min max",
  },
  cpp: {
    grow: "push_back emplace_back push",
    sort: "sort stable_sort",
    scan: "count find reverse",
    constant:
      "size length begin end cbegin cend empty at abs pop_back back front sqrt floor ceil min max",
  },
  heap: {
    heapPush: "offer add push emplace",
    heapPop: "poll pop",
    constant: "peek top size empty isEmpty",
    scan: "contains",
  },
  hash: {
    constant: "contains containsKey count find get has",
    grow: "put add insert",
  },
  tree: {
    heapPop: "contains containsKey count find get has",
    heapPush: "put add insert",
  },
};
const lookup = new Map(
  Object.entries(tables).map(([key, groups]) => [
    key,
    new Map(
      Object.entries(groups).flatMap(([op, labels]) =>
        labels.split(" ").map((label) => [label, operations[op]]),
      ),
    ),
  ]),
);
function builtin(language, label, type, args, receiver) {
  if (language === "js") return lookup.get(language).get(label);
  if (type === "heap") {
    if (label === "remove")
      return args.length ? operations.scan : operations.heapPop;
    return lookup.get("heap").get(label);
  }
  if (type === "ambiguous") return;
  if (type === "hash" || type === "tree") {
    const op = lookup.get(type).get(label);
    if (op) return op;
  }
  if (language === "python") {
    if (
      ["heappush", "heapify", "heappop", "heapreplace", "heappushpop"].includes(
        label,
      ) &&
      receiver &&
      receiver !== "heapq"
    )
      return;
    if (
      label === "insert" &&
      (args.length !== 2 || !receiver || (type && type !== "list"))
    )
      return;
    if (["min", "max"].includes(label) && args.length > 1)
      return operations.constant;
    if (["list", "dict", "set", "tuple"].includes(label) && !args.length)
      return operations.constant;
    if (label === "pop" && type === "list")
      return args.length ? operations.scan : operations.constant;
  }
  if (language === "java" && label === "add" && args.length > 1)
    return type === "list" ? operations.insert : undefined;
  if (language === "java" && label === "contains" && type !== "list") return;
  return lookup.get(language)?.get(label);
}
module.exports = { builtin };
