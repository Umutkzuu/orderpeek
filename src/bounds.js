"use strict";
const { whileCost } = require("./interval");
const { one, linear, max, multiply } = require("./cost");

function bound(text) {
  if (!text || text.length > 512) return;
  const tokens = text.match(/[A-Za-z_$][\w$]*|\d+|\*\*|\/\/|[^\s]/g) || [];
  let pos = 0;
  const peek = () => tokens[pos];
  function take(value) {
    if (peek() !== value) return false;
    pos++;
    return true;
  }
  const number = () => /^\d+$/.test(peek() || "");
  const id = () => /^[A-Za-z_$]/.test(peek() || "");
  function reference() {
    if (!id()) return false;
    pos++;
    while (pos < tokens.length) {
      if (take("[")) {
        if (!sum() || !take("]")) return false;
      } else if (take(".")) {
        if (!id()) return false;
        const prop = tokens[pos++];
        if (["length", "size"].includes(prop) && take("(") && !take(")"))
          return false;
      } else break;
    }
    return true;
  }
  function atom() {
    if (take("-") || take("+")) return atom();
    if (take("(")) {
      if (
        ["int", "long", "size_t"].includes(peek()) &&
        tokens[pos + 1] === ")"
      ) {
        pos += 2;
        return atom();
      }
      const inside = sum();
      return take(")") ? inside : undefined;
    }
    if (number()) {
      pos++;
      return one;
    }
    if (peek() === "len" && tokens[pos + 1] === "(") {
      pos += 2;
      return reference() && take(")") ? linear : undefined;
    }
    return reference() ? linear : undefined;
  }
  function power() {
    const base = atom();
    if (!base || !take("**")) return base;
    if (!number()) return;
    const exponent = Number(tokens[pos++]);
    if (exponent <= 99) return base.map((x) => x * exponent);
  }
  function product() {
    let result = power();
    while (result) {
      if (take("*")) {
        const rhs = power();
        if (!rhs) return;
        result = multiply(result, rhs);
      } else if (take("/") || take("//")) {
        if (!number() || Number(tokens[pos++]) === 0) return;
      } else break;
    }
    return result;
  }
  function sum() {
    let result = product();
    while (result && (take("+") || take("-"))) {
      const rhs = product();
      if (!rhs) return;
      result = max(result, rhs);
    }
    return result;
  }
  const result = sum();
  return pos === tokens.length ? result : undefined;
}
function span(start, end) {
  const a = bound(start),
    b = bound(end);
  return a && b ? max(a, b) : undefined;
}
function rangeCost(rhs) {
  if (!rhs.startsWith("range(")) return linear;
  const [a, b, step, ...extra] = rhs.slice(6, -1).split(",");
  if (extra.length || (step !== undefined && !/^-?[1-9]\d*$/.test(step)))
    return;
  return span(a, b ?? "0");
}
module.exports = { span, rangeCost, whileCost };
