"use strict";
const ts = require("typescript");
const { one, linear, log, max, multiply } = require("./cost");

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
function shape(n) {
  if (!n) return [];
  if (n.kind !== undefined) {
    if (ts.isBlock(n)) return n.statements.flatMap(shape);
    if (ts.isIfStatement(n))
      return [{ branches: [shape(n.thenStatement), shape(n.elseStatement)] }];
    if (ts.isReturnStatement(n) || ts.isBreakStatement(n)) return ["exit"];
    if (ts.isExpressionStatement(n) || ts.isVariableStatement(n))
      return [n.getText()];
    return ["?"];
  }
  const field = (k) => n.childForFieldName(k);
  if (["block", "compound_statement", "else_clause"].includes(n.type))
    return n.namedChildren.flatMap(shape);
  if (n.type === "if_statement") {
    const alternatives = n.namedChildren.filter(
      (c) => c.type === "elif_clause" || c.type === "else_clause",
    );
    if (alternatives.length)
      return [
        {
          branches: [
            shape(field("consequence")),
            ...alternatives.map((c) =>
              shape(c.childForFieldName("consequence") || c),
            ),
            ...(alternatives.at(-1).type === "else_clause" ? [] : [[]]),
          ],
        },
      ];
    return [
      { branches: [shape(field("consequence")), shape(field("alternative"))] },
    ];
  }
  if (["return_statement", "break_statement"].includes(n.type)) return ["exit"];
  if (n.type === "comment") return [];
  if (
    [
      "expression_statement",
      "declaration",
      "local_variable_declaration",
    ].includes(n.type)
  )
    return [n.text];
  return ["?"];
}
function whileCost(test, body) {
  const cond = test.replace(/\s+/g, "").replace(/^\((.*)\)$/, "$1");
  const m =
    /^([a-zA-Z_]\w*)(<=?|>=?)([a-zA-Z_]\w*|\d+|len\(\w+\)|\w+\.(?:length|size\(\)))$/.exec(
      cond,
    );
  if (!m || m[1] === m[3]) return;
  const [, a, op, b] = m;
  const [l, r] = op.startsWith("<") ? [a, b] : [b, a];
  const statements = shape(body);
  let mid;
  const first = statements[0];
  const clean = (s) =>
    s
      .replace(/^\s*(?:let|const|var|int|long|auto|size_t)\s+/, "")
      .replace(/[\s;]/g, "");
  if (typeof first === "string") {
    const parts = clean(first).split("=");
    const half = parts[1]
      ?.replace(/^Math\.floor\((.*)\)$/, "$1")
      .replace(/^\((.*)\)$/, "$1")
      .replace(/\/\/2$|>>1$/, "/2");
    if (
      [
        "(" + l + "+" + r + ")/2",
        "(" + r + "+" + l + ")/2",
        l + "+(" + r + "-" + l + ")/2",
      ].includes(half) &&
      /^\w+$/.test(parts[0]) &&
      ![l, r].includes(parts[0])
    ) {
      mid = parts[0];
      statements.shift();
    }
  }
  const changes = new Set(
    mid
      ? [l + "=" + mid + "+1", r + "=" + mid + "-1"]
      : [
          l + "++",
          "++" + l,
          l + "+=1",
          l + "=" + l + "+1",
          r + "--",
          "--" + r,
          r + "-=1",
          r + "=" + r + "-1",
        ],
  );
  function paths(seq, states) {
    for (const s of seq) {
      if (!states.size) break;
      if (typeof s !== "string") {
        states = new Set(
          s.branches.flatMap((branch) => [...paths(branch, new Set(states))]),
        );
      } else if (s === "exit") states.clear();
      else if (changes.has(clean(s))) states = new Set([true]);
      else if (s === "?" || /[=]|[+]{2}|--/.test(s)) throw Error();
    }
    return states;
  }
  try {
    const ends = paths(statements, new Set([false]));
    if (ends.size && !ends.has(false)) return mid ? log : linear;
  } catch {
    return;
  }
}
module.exports = { span, rangeCost, whileCost };
