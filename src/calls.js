"use strict";
const { bigO, multiply } = require("./cost");

function callGraph(bindings, evaluate) {
  const memo = new Map();
  const stack = new Set();
  let budget;
  function run(fn, tr) {
    const key = fn.id === undefined || fn.kind !== undefined ? fn : fn.id;
    if (stack.has(key) || stack.size >= 24) return null;
    if (!stack.size) budget = 128;
    const cache = memo.get(key);
    if (cache?.tr === tr) return cache.result;
    if (--budget < 0) return null;
    stack.add(key);
    try {
      const result = evaluate(fn, tr, (site, label, arity, method) => {
        const target = bindings(fn, site, label, method);
        if (target === undefined) return;
        if (!target || target.arity !== arity) return null;
        return run(target.fn, tr);
      });
      if (result.time !== "?" && result.space !== "?")
        memo.set(key, { tr, result });
      return result;
    } finally {
      stack.delete(key);
    }
  }
  return run;
}

function contributions(tr, note, cost, allocate) {
  const excluded = new Set();
  let missingSpace = false,
    childGrows = false;
  function exclude(name) {
    if (excluded.size < 20) excluded.add(name);
    else if (!excluded.has(name)) excluded.add("…");
  }
  function omit(node, label) {
    const name = label.replace(/\s+/g, " ").slice(0, 60);
    exclude(name);
    missingSpace = true;
    note(node, (tr ? "Hesap dışı çağrı" : "Excluded call") + " · " + name);
  }
  function include(node, label, rate, target, simpleArgs = true) {
    if (target === undefined) return false;
    if (!target || !target.work || (!simpleArgs && target.work.some(Boolean))) {
      omit(node, label);
      return true;
    }
    const total = multiply(rate, target.work);
    cost(total);
    if (target.excluded) for (const name of target.excluded) exclude(name);
    childGrows ||= target.grows;
    if (!target.storage || (rate.some(Boolean) && target.grows))
      missingSpace = true;
    else allocate(target.storage);
    note(
      node,
      (tr ? "Yerel çağrı" : "Local call") +
        " · " +
        label +
        " · " +
        bigO(total) +
        (target.excluded ? (tr ? " (kısmi)" : " (partial)") : ""),
    );
    return true;
  }
  function finish(result, time, space, recursive, grows) {
    if (excluded.size) {
      if (!recursive && result.time !== "?") {
        result.partialTime = result.time;
        result.excluded = [...excluded];
      }
      result.time = "?";
    }
    if (missingSpace) result.space = "?";
    if (recursive && (excluded.size || missingSpace))
      result.time = result.space = "?";
    const recurrent = { "O(n)": [1, 0], "O(log n)": [0, 1] };
    if (result.time !== "?" || result.partialTime)
      result.work = recursive ? recurrent[result.time] : time;
    if (result.space !== "?")
      result.storage = recursive ? recurrent[result.space] : space;
    result.grows = grows || childGrows || space.some(Boolean);
    return result;
  }
  return { omit, include, finish };
}
function timeLabel(r, tr, compact = false) {
  if (!r.partialTime) return r.time;
  const names =
    r.excluded.length <= 2 &&
    (!compact || r.excluded.every((n) => /^[a-zA-Z_]\w{0,11}$/.test(n)))
      ? r.excluded.map((name) => name + "()").join(", ")
      : tr
        ? "bazı çağrılar"
        : "some calls";
  return (
    r.partialTime +
    (tr ? " (" + names + " hariç)" : " (excluding " + names + ")")
  );
}
function bind(map, key, target) {
  map.set(key, map.has(key) ? null : target);
}
module.exports = { callGraph, contributions, timeLabel, bind };
