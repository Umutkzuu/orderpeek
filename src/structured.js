"use strict";
const { span, rangeCost, whileCost } = require("./bounds");
const { collections, cacheMode } = require("./collections");
const { one, linear, log, multiply, max, bigO } = require("./cost");
const { callGraph, contributions } = require("./calls");
const { builtin } = require("./builtins");
const { nativeBindings } = require("./bindings");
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
    return rangeCost(rhs);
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
    return span(start, bound);
  if (
    (up && Number(start) > 0 && /^(\*=[2-9]\d*|<<=[1-9]\d*)$/.test(step)) ||
    (!up &&
      (Number(bound) > 0 || (op === ">" && bound === "0")) &&
      /^(\/=[2-9]\d*|>>=[1-9]\d*)$/.test(step))
  )
    return fixed ? one : log;
}
const graphs = new WeakMap();
function analyze(root, i, language, tr = false) {
  let fn = root.namedDescendantForIndex(i, i);
  while (fn && !functions.includes(fn.type)) fn = fn.parent;
  if (!fn) return null;
  if (!graphs.has(root))
    graphs.set(
      root,
      callGraph(
        nativeBindings(root, language, functions, nameOf),
        (node, lang, lookup) => evaluate(node, language, lang, lookup),
      ),
    );
  return graphs.get(root)(fn, tr);
}
function evaluate(fn, language, tr, lookup) {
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
  const env = collections(params, language, fn);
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
  let grows = false;
  const local = contributions(tr, note, cost, allocate);
  function visit(n, rate) {
    if (!n || functions.includes(n.type) || n.type === "comment") return;
    env.learn(n);
    const children = n.namedChildren;
    if (
      n.type === "assignment" &&
      field(n, "left")?.type === "subscript" &&
      env.get(field(field(n, "left"), "value")) === "hash"
    ) {
      grows = true;
      allocate(rate);
      note(n, t("Dictionary growth", "Sözlük büyümesi") + " · " + bigO(rate));
    }
    if (language === "cpp" && n.type === "subscript_expression") {
      const type = env.get(field(n, "argument"));
      if (type === "hash" || type === "tree") {
        const work = type === "tree" ? multiply(rate, log) : rate;
        cost(work);
        grows = true;
        allocate(rate);
        note(
          n,
          (type === "tree"
            ? t("Ordered map access", "Sıralı sözlük erişimi")
            : t(
                "Hash map access · average",
                "Hash tablosu erişimi · ortalama",
              )) +
            " · " +
            bigO(work),
        );
      }
    }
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
        "do_statement",
        "lambda",
        "lambda_expression",
        "generator_expression",
      ].includes(n.type)
    ) {
      return unknown(n, t("Unresolved control flow", "Kontrol akışı belirsiz"));
    }
    if (
      [
        "while_statement",
        "for_statement",
        "enhanced_for_statement",
        "for_range_loop",
      ].includes(n.type)
    ) {
      const factor =
        n.type === "while_statement"
          ? whileCost(field(n, "condition")?.text || "", field(n, "body"))
          : loopFactor(n, language);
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
          const factor = loopFactor(c, language);
          if (!factor) return unknown(n, t("Unknown range", "Aralık belirsiz"));
          inner = multiply(inner, factor);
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
      const receiver =
        field(n, "object") ||
        field(callee, "object") ||
        field(callee, "argument");
      const type = env.get(receiver);
      const self =
        !!receiver && ["self", "this", "cls"].includes(receiver.text);
      const direct = !receiver && callee?.type === "identifier";
      const display = (
        receiver ? compact(receiver) + "." + label : compact(callee)
      ).slice(0, 60);
      if (label === name && (direct || self))
        calls.push({
          arg: args.length === 1 ? args[0].text : "",
          rate,
          line: n.startPosition.row,
        });
      else if (
        (direct || self) &&
        local.include(
          n,
          display,
          rate,
          lookup(n, label, args.length, self),
          args.every(
            (a) =>
              /^(?:len\([a-zA-Z_]\w*\)|[a-zA-Z_]\w*\.(?:size|length)\(\))$/.test(
                compact(a),
              ) ||
              [
                "identifier",
                "attribute",
                "field_access",
                "field_expression",
              ].includes(a.type),
          ),
        )
      ) {
        for (const c of children) walk(c);
        return;
      } else if (
        language === "cpp" &&
        label === "swap" &&
        args.length === 2 &&
        args.every((x) => x.type === "subscript_expression")
      ) {
        note(n, t("Element swap", "Eleman takası") + " · " + bigO(rate));
      } else if (label === "print" && language === "python" && !receiver) {
        note(
          n,
          t("Assumes fixed-size output", "Sabit boyutlu çıktı varsayımı"),
        );
      } else if (
        ["contains", "containsKey"].includes(label) &&
        !["list", "hash", "tree", "heap"].includes(type)
      ) {
        local.omit(n, display);
      } else {
        if (language === "python" && ["sort", "sorted"].includes(label)) {
          for (const arg of args) {
            if (
              arg.type !== "keyword_argument" ||
              field(arg, "name")?.text !== "key"
            )
              continue;
            const key = field(arg, "value");
            if (!key || key.type === "none") continue;
            if (
              key.type !== "identifier" ||
              !local.include(n, key.text, scan, lookup(n, key.text, 1, false))
            )
              local.omit(n, key.text);
          }
        }
        const op = builtin(language, label, type, args, receiver?.text);
        if (!op) local.omit(n, display);
        else {
          const work = multiply(rate, op.time);
          cost(work);
          if (op.growth) {
            grows = true;
            allocate(multiply(rate, op.growth));
          }
          if (op.workspace) unknownSpace = true;
          if (
            rate[0] &&
            op.time[0] &&
            ["index", "contains", "indexOf"].includes(label)
          )
            hint = "lookup";
          const context =
            type === "hash"
              ? t("Hash · average", "Hash · ortalama")
              : type === "tree"
                ? t("Ordered tree", "Sıralı ağaç")
                : type === "heap"
                  ? t("Heap", "Öncelik kuyruğu")
                  : label;
          if (
            op.time.some(Boolean) ||
            op.growth ||
            type === "hash" ||
            type === "heap"
          )
            note(n, context + " · " + bigO(work));
        }
      }
    }
    if (
      n.type === "comparison_operator" &&
      n.children.some((c) => ["in", "not in"].includes(c.type))
    ) {
      const container = env.get(children.at(-1));
      if (container === "literal") {
        note(
          n,
          t("Fixed string membership", "Sabit metinde arama") +
            " · " +
            bigO(rate),
        );
      } else if (container === "untyped") {
        unknown(n, t("Unknown field type", "Alan türü belirsiz"));
      } else if (container === "ambiguous")
        unknown(
          n,
          t("Collection type depends on branch", "Koleksiyon türü dala bağlı"),
        );
      else if (container === "hash") {
        note(
          n,
          t("Hash lookup · average", "Hash araması · ortalama") +
            " · " +
            bigO(rate),
        );
      } else {
        cost(scan);
        if (rate[0]) hint = "lookup";
        note(
          n,
          t("Assuming sequence scan", "Sıralı tarama varsayımı") +
            " · " +
            bigO(scan),
        );
      }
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
      const dims = children
        .filter((child) => child.type === "dimensions_expr")
        .map((child) => child.namedChild(0));
      if (n.type === "array_declarator") {
        for (
          let d = n;
          d?.type === "array_declarator";
          d = field(d, "declarator")
        )
          dims.push(field(d, "size"));
      }
      if (n.type === "new_expression") {
        for (
          let d = field(n, "declarator");
          d;
          d = d.namedChildren.find((c) => c.type === "new_declarator")
        )
          dims.push(field(d, "length"));
      }
      let size = one;
      for (const dim of dims) {
        if (!dim) continue;
        const factor = span("0", compact(dim));
        if (!factor)
          return unknown(
            n,
            t("Unknown array dimension", "Dizi boyutu belirsiz"),
          );
        size = multiply(size, factor);
      }
      const once = n.parent?.type === "return_statement";
      if (!once) size = multiply(size, rate);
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
  return local.finish(
    require("./recursion").resolve(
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
      language === "python" ? cacheMode(fn) : undefined,
    ),
    time,
    space,
    calls.length > 0,
    grows,
  );
}
module.exports = { analyze, functions };
