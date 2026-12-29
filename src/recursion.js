"use strict";
function resolve(result, calls, parameter, guard, tr, cache) {
  if (!calls.length) return result;
  const t = (en, tu) => (tr ? tu : en);
  const args = calls.map((c) => c.arg.replace(/\s+/g, ""));
  const simple =
    result.time === "O(1)" &&
    result.space === "O(1)" &&
    guard &&
    calls.every((c) => !c.rate[0] && !c.rate[1]) &&
    /^[a-zA-Z_]\w*$/.test(parameter || "");
  result.time = result.space = "?";
  let rule;
  if (simple) {
    if (args.length === 1 && args[0] === parameter + "-1") {
      result.time = result.space = "O(n)";
      rule = "T(n−1) + O(1)";
    } else if (
      args.length === 1 &&
      [
        parameter + "//2",
        parameter + "/2",
        "Math.floor(" + parameter + "/2)",
        parameter + ">>1",
      ].includes(args[0])
    ) {
      result.time = result.space = "O(log n)";
      rule = "T(n/2) + O(1)";
    } else if (
      args.length === 2 &&
      args.includes(parameter + "-1") &&
      args.includes(parameter + "-2")
    ) {
      if (cache === "memo") {
        result.time = result.space = "O(n)";
        rule = t(
          "Cached Fibonacci · one evaluation per state",
          "Önbellekli Fibonacci · her durum bir kez",
        );
      } else if (cache === "bounded") {
        result.notes.push({
          line: calls[0].line,
          reason: t(
            "Cache eviction unresolved",
            "Önbellekten çıkarma belirsiz",
          ),
        });
      } else {
        result.time = "O(2^n)";
        result.space = "O(n)";
        rule = t(
          "Fibonacci pattern · upper bound",
          "Fibonacci kalıbı · üst sınır",
        );
        result.hint = "memo";
      }
    }
  }
  result.notes.unshift({
    line: calls[0].line,
    reason: rule
      ? rule + t(" · includes stack", " · çağrı yığını dahil")
      : t("Unresolved recursion", "Özyineleme belirsiz"),
  });
  return result;
}
module.exports = { resolve };
