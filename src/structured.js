"use strict";
const { one, linear, log, multiply, max, bigO } = require("./cost");
const functions = [
  "function_definition",
  "method_declaration",
  "constructor_declaration",
];
const field = (n, key) => n?.childForFieldName(key);
const compact = (n) => n?.text.replace(/\s+/g, "") || "";
function nameOf(fn) {
  let d = fn;
  while (field(d, "declarator")) d = field(d, "declarator");
  return (field(fn, "name") || d).text.split("::").pop();
}
function loopFactor(n, language) {
  if (language === "python") {
    const rhs = compact(field(n, "right"));
    return /^range\(-?\d+(,-?\d+){0,2}\)$/.test(rhs) ? one : linear;
  }
  if (n.type !== "for_statement") return linear;
  const init = compact(field(n, "init") || field(n, "initializer"));
  const condition = compact(field(n, "condition")).match(
    /^([a-zA-Z_]\w*)(<=?|>=?)(.+)$/,
  );
  if (!condition) return;
  const [, id, op, bound] = condition;
  const start = init.replace(/;$/, "").split("=").pop();
  if (!init.split("=")[0].endsWith(id)) return;
  const up = op.startsWith("<");
  const update = compact(field(n, "update"));
  const step = update.startsWith(id)
    ? update.slice(id.length)
    : update.endsWith(id)
      ? update.slice(0, -id.length)
      : "";
  const fixed = /^\d+$/.test(start) && /^\d+$/.test(bound);
  if ((up ? /^(\+\+|\+=[1-9]\d*)$/ : /^(--|-=[1-9]\d*)$/).test(step))
    return fixed ? one : linear;
  if (
    (up && Number(start) > 0 && /^(\*=[2-9]\d*|<<=[1-9]\d*)$/.test(step)) ||
    (!up &&
      (Number(bound) > 0 || (op === ">" && bound === "0")) &&
      /^(\/=[2-9]\d*|>>=[1-9]\d*)$/.test(step))
  )
    return fixed ? one : log;
}
function analyze(root, i, language, tr = false) {
  let fn = root.namedDescendantForIndex(i, i);
  while (fn && !functions.includes(fn.type)) fn = fn.parent;
  if (!fn) return null;
  const t = (en, tu) => (tr ? tu : en);
  const calls = [];
  let hint,
    guard = false;
  const notes = [],
    name = nameOf(fn),
    body = field(fn, "body");
  const params =
    (
      field(fn, "parameters") ||
      field(fn, "declarator")?.descendantsOfType("parameter_list")[0]
    )?.namedChildren?.filter((p) => !["self", "cls"].includes(p.text)) || [];
  const param =
    params.length === 1
      ? (
          field(params[0], "name") ||
          field(params[0], "declarator") ||
          params[0].namedChild(0) ||
          params[0]
        ).text
      : "";
  let time = one,
    space = one,
    unknownTime = false,
    unknownSpace = false;
  const note = (n, reason) => {
    if (notes.length < 20) notes.push({ line: n.startPosition.row, reason });
  };
  function unknown(n, reason) {
    unknownTime = unknownSpace = true;
    note(n, reason);
  }
  const allocate = (r) => {
    space = max(space, r);
  };
  const cost = (r) => {
    time = max(time, r);
  };
  function visit(n, rate) {
    if (!n || functions.includes(n.type) || n.type === "comment") return;
    const children = n.namedChildren;
    const walk = (node, r = rate) => visit(node, r);
    if (n.type === "if_statement") {
      const condition = compact(field(n, "condition")).replace(/[()]/g, "");
      const yes = field(n, "consequence");
      if (
        condition.startsWith(param) &&
        /^(<=?|==)\d+$/.test(condition.slice(param.length)) &&
        (yes?.type === "return_statement" ||
          yes?.namedChildren.some((c) => c.type === "return_statement"))
      )
        guard = true;
    }
    cost(rate);
    if (
      [
        "while_statement",
        "do_statement",
        "lambda",
        "lambda_expression",
        "generator_expression",
      ].includes(n.type)
    ) {
      return unknown(n, t("Unresolved control flow", "Kontrol akışı belirsiz"));
    }
    if (
      ["for_statement", "enhanced_for_statement", "for_range_loop"].includes(
        n.type,
      )
    ) {
      const factor = loopFactor(n, language);
      if (!factor)
        return unknown(n, t("Loop bound unresolved", "Döngü sınırı belirsiz"));
      const inner = multiply(rate, factor);
      note(n, t("Loop body", "Döngü gövdesi") + " · " + bigO(inner));
      cost(inner);
      const hot = ["body", "condition", "update"].map((k) => field(n, k)?.id);
      for (const c of children) walk(c, hot.includes(c.id) ? inner : rate);
      return;
    }
    if (n.type.endsWith("_comprehension")) {
      let inner = rate;
      for (const c of children) {
        if (c.type === "for_in_clause") {
          walk(field(c, "right"), inner);
          inner = multiply(inner, loopFactor(c, language));
        } else if (c.type === "if_clause") walk(c, inner);
      }
      cost(inner);
      allocate(inner);
      note(n, t("Comprehension", "Üreteç") + " · " + bigO(inner));
      walk(field(n, "body"), inner);
      return;
    }
    const scan = multiply(rate, linear);
    if (["call", "method_invocation", "call_expression"].includes(n.type)) {
      const callee = field(n, "function") || field(n, "name");
      const label = compact(callee)
        .split(/::|\.|->/)
        .pop();
      const args = field(n, "arguments")?.namedChildren || [];
      if (rate[0] && ["contains", "indexOf", "index"].includes(label))
        hint = "lookup";
      if (label === name)
        calls.push({
          arg: args.length === 1 ? args[0].text : "",
          rate,
          line: n.startPosition.row,
        });
      else if (
        ["append", "push_back", "emplace_back", "push", "add", "put"].includes(
          label,
        )
      ) {
        allocate(rate);
        note(n, label + " · " + bigO(rate));
      } else if (["sorted", "sort", "stable_sort"].includes(label)) {
        const sort = multiply(scan, log);
        cost(sort);
        if (label === "sorted") allocate(scan);
        else unknownSpace = true;
        note(n, label + " · " + bigO(sort));
      } else if (
        [
          "sum",
          "count",
          "index",
          "indexOf",
          "contains",
          "find",
          "reverse",
          "copy",
          "extend",
          "toArray",
          "list",
          "dict",
          "set",
          "tuple",
          "any",
          "all",
          "min",
          "max",
        ].includes(label)
      ) {
        if (
          args.length === 1 ||
          !["min", "max", "list", "dict", "set", "tuple"].includes(label)
        ) {
          cost(scan);
          if (
            [
              "copy",
              "extend",
              "toArray",
              "list",
              "dict",
              "set",
              "tuple",
            ].includes(label)
          )
            allocate(scan);
          note(n, label + " · " + bigO(scan));
        }
      } else if (
        ![
          "size",
          "length",
          "begin",
          "end",
          "cbegin",
          "cend",
          "empty",
          "len",
          "range",
          "enumerate",
          "zip",
          "reversed",
          "get",
          "at",
          "abs",
          "pop_back",
          "back",
          "front",
          "isEmpty",
          "int",
          "float",
          "str",
          "bool",
          "sqrt",
          "floor",
          "ceil",
        ].includes(label)
      ) {
        unknown(
          n,
          t("Unknown call", "Bilinmeyen çağrı") + " · " + label.slice(0, 60),
        );
      }
    }
    if (
      n.type === "comparison_operator" &&
      n.children.some((c) => ["in", "not in"].includes(c.type))
    ) {
      cost(scan);
      if (rate[0]) hint = "lookup";
      note(n, t("Membership scan", "Üyelik taraması") + " · " + bigO(scan));
    }
    if (
      n.type === "slice" ||
      (n.type === "binary_operator" &&
        children.some((c) => c.type === "list") &&
        n.children.some((c) => c.type === "*"))
    ) {
      cost(scan);
      allocate(scan);
      note(n, t("Sequence copy", "Dizi kopyası") + " · " + bigO(scan));
    }
    if (
      n.type === "array_creation_expression" ||
      n.type === "new_expression" ||
      n.type === "array_declarator"
    ) {
      const dims = n.descendantsOfType("dimensions_expr");
      let size = rate;
      if (dims.length) {
        for (const dim of dims)
          if (!/^\[\d+\]$/.test(compact(dim))) size = multiply(size, linear);
      } else if (/\[[^\d\]]/.test(compact(n))) size = scan;
      allocate(size);
      cost(size);
      note(n, t("Array", "Dizi") + " · " + bigO(size));
    }
    if (
      n.type === "declaration" &&
      /^(std::)?vector</.test(compact(field(n, "type"))) &&
      /\([^)]+\)/.test(n.text)
    ) {
      allocate(scan);
      cost(scan);
      note(n, "vector · " + bigO(scan));
    }
    if (
      n.type === "object_creation_expression" &&
      field(n, "arguments")?.namedChildCount
    ) {
      allocate(scan);
      cost(scan);
      note(n, t("Constructor estimate", "Kurucu tahmini") + " · " + bigO(scan));
    }
    for (const c of children) walk(c);
  }
  if (fn.hasError || !body)
    unknown(fn, t("Check syntax", "Sözdizimini kontrol et"));
  else visit(body, one);
  if (!notes.length && !calls.length)
    note(
      fn,
      t(
        "Only fixed-cost operations detected",
        "Yalnızca sabit maliyetli işlemler algılandı",
      ),
    );
  return require("./recursion").resolve(
    {
      hint,
      name,
      line: fn.startPosition.row,
      time: unknownTime ? "?" : bigO(time),
      space: unknownSpace ? "?" : bigO(space),
      notes,
    },
    calls,
    param,
    guard,
    tr,
  );
}
module.exports = { analyze, functions };
