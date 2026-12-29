"use strict";
const ts = require("typescript");
const { linear, log } = require("./cost");
const field = (node, key) => node.childForFieldName(key);
const text = (n) => (n.kind === undefined ? n.text : n.getText());
const compact = (n) => text(n).replace(/[\s;]/g, "");

function targets(node, names) {
  if (!node) return false;
  if (node.kind !== undefined) {
    if (ts.isIdentifier(node)) return names.has(node.text);
    if (ts.isArrayLiteralExpression(node) || ts.isArrayBindingPattern(node))
      return node.elements.some((e) => targets(e, names));
    if (ts.isElementAccessExpression(node)) return false;
    return true;
  }
  if (node.type === "identifier") return names.has(node.text);
  if (["subscript", "subscript_expression", "array_access"].includes(node.type))
    return false;
  if (["pattern_list", "tuple_pattern", "list_pattern"].includes(node.type))
    return node.namedChildren.some((c) => targets(c, names));
  return true;
}
function modifies(node, names) {
  if (!node) return false;
  if (node.kind !== undefined) {
    if (ts.isVariableDeclaration(node) && targets(node.name, names))
      return true;
    if (
      ts.isBinaryExpression(node) &&
      ts.isAssignmentOperator(node.operatorToken.kind) &&
      targets(node.left, names)
    )
      return true;
    if (
      (ts.isPostfixUnaryExpression(node) || ts.isPrefixUnaryExpression(node)) &&
      [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(
        node.operator,
      ) &&
      targets(node.operand, names)
    )
      return true;
    return !!ts.forEachChild(node, (c) => modifies(c, names));
  }
  const roles = {
    assignment: "left",
    augmented_assignment: "left",
    assignment_expression: "left",
    variable_declarator: "name",
    init_declarator: "declarator",
    named_expression: "name",
    update_expression: "argument",
  };
  const role = roles[node.type];
  if (role && targets(field(node, role) || node.namedChild(0), names))
    return true;
  if (
    node.type === "call_expression" &&
    ["swap", "std::swap"].includes(field(node, "function")?.text) &&
    field(node, "arguments").namedChildren.some((c) => targets(c, names))
  )
    return true;
  return node.namedChildren.some((c) => modifies(c, names));
}
function shape(n) {
  if (!n) return [];
  if (n.kind !== undefined) {
    if (ts.isBlock(n)) return n.statements.flatMap(shape);
    if (ts.isIfStatement(n))
      return [
        {
          tests: [n.expression],
          branches: [shape(n.thenStatement), shape(n.elseStatement)],
        },
      ];
    if (ts.isReturnStatement(n) || ts.isBreakStatement(n)) return ["exit"];
    if (ts.isExpressionStatement(n) || ts.isVariableStatement(n)) return [n];
    return ["?"];
  }
  if (["block", "compound_statement", "else_clause"].includes(n.type))
    return n.namedChildren.flatMap(shape);
  if (n.type === "if_statement") {
    const alternatives = n.namedChildren.filter((c) =>
      ["elif_clause", "else_clause"].includes(c.type),
    );
    const tests = [field(n, "condition")];
    const branches = [shape(field(n, "consequence"))];
    if (alternatives.length) {
      for (const alt of alternatives) {
        tests.push(field(alt, "condition"));
        branches.push(shape(field(alt, "consequence") || alt));
      }
      if (alternatives.at(-1).type !== "else_clause") branches.push([]);
    } else branches.push(shape(field(n, "alternative")));
    return [{ tests, branches }];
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
    return [n];
  return ["?"];
}
function midpoint(n, l, r) {
  if (!n || typeof n === "string" || n.branches) return;
  const parts = text(n)
    .replace(/^\s*(?:let|const|var|int|long|auto|size_t)\s+/, "")
    .replace(/[\s;]/g, "")
    .split("=");
  if (
    parts.length !== 2 ||
    !/^[A-Za-z_]\w*$/.test(parts[0]) ||
    [l, r].includes(parts[0])
  )
    return;
  const half = parts[1]
    .replace(/^Math\.floor\((.*)\)$/, "$1")
    .replace(/^\((.*)\)$/, "$1")
    .replace(/\/\/2$|>>1$/, "/2");
  if (
    [
      "(" + l + "+" + r + ")/2",
      "(" + r + "+" + l + ")/2",
      l + "+(" + r + "-" + l + ")/2",
    ].includes(half)
  )
    return parts[0];
}
function whileCost(test, body) {
  const cond = test.replace(/\s+/g, "").replace(/^\((.*)\)$/, "$1");
  const m =
    /^([a-zA-Z_]\w*)(<=?|>=?)([a-zA-Z_]\w*|\d+|len\(\w+\)|\w+\.(?:length|size\(\)))$/.exec(
      cond,
    );
  if (!m || m[1] === m[3]) return;
  const [l, r] = m[2].startsWith("<") ? [m[1], m[3]] : [m[3], m[1]];
  const statements = shape(body);
  const mid = midpoint(statements[0], l, r);
  if (mid) statements.shift();
  const names = new Set([l, r, mid]);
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
      if (s === "?") return null;
      if (s === "exit") {
        states.clear();
        continue;
      }
      if (s.branches) {
        if (s.tests.some((t) => modifies(t, names))) return null;
        const merged = new Set();
        for (const branch of s.branches) {
          const ends = paths(branch, new Set(states));
          if (!ends) return null;
          for (const state of ends) merged.add(state);
        }
        states = merged;
      } else if (changes.has(compact(s))) states = new Set([true]);
      else if (modifies(s, names)) return null;
    }
    return states;
  }
  const ends = paths(statements, new Set([false]));
  if (ends?.size && !ends.has(false)) return mid ? log : linear;
}
module.exports = { whileCost };
