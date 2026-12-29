"use strict";
const field = (n, k) => n?.childForFieldName(k);
function kind(text) {
  if (
    /^(?:new\s+)?(?:java\.util\.|std::)?(?:PriorityQueue|priority_queue)\b/.test(
      text,
    )
  )
    return "heap";
  if (
    /^(?:new\s+)?(?:java\.util\.|typing\.|std::)?(?:HashSet|HashMap|LinkedHashSet|LinkedHashMap|unordered_map|unordered_set|dict|set|Dict|Set\b(?=\[))\b/.test(
      text,
    ) &&
    !/^std::set\b/.test(text)
  )
    return "hash";
  if (
    /^(?:new\s+)?(?:java\.util\.|std::)?(?:TreeSet|TreeMap|set|map)\b/.test(
      text,
    )
  )
    return "tree";
  if (
    /^(?:new\s+)?(?:ArrayList|List|list|vector)\b/.test(text) ||
    text.startsWith("[")
  )
    return "list";
}
function pythonField(n) {
  if (n?.type === "attribute" && field(n, "object")?.text === "self")
    return "self." + field(n, "attribute").text;
}
function constantString(n) {
  return (
    n?.type === "string" &&
    !n.namedChildren.some((c) => c.type === "interpolation")
  );
}
function collections(params, language, fn) {
  const types = new Map();
  const learn = (n) => {
    let id, value;
    if (n.type === "assignment") {
      const left = field(n, "left"),
        right = field(n, "right");
      id =
        pythonField(left) ||
        (left?.type === "identifier" ? left.text : undefined);
      if (!id) return;
      if (constantString(right)) value = "literal";
      else if (
        [
          "dictionary",
          "set",
          "dictionary_comprehension",
          "set_comprehension",
        ].includes(right?.type)
      )
        value = "hash";
      else
        value =
          types.get(pythonField(right) || right?.text) ||
          kind(right?.text || field(n, "type")?.text || "");
    } else if (n.type === "variable_declarator") {
      id = field(n, "name")?.text;
      value =
        kind(field(n, "value")?.text || "") ||
        kind(field(n.parent, "type")?.text || "");
    } else if (n.type === "declaration" || n.type === "parameter_declaration") {
      const declarator = field(n, "declarator");
      const target =
        declarator?.type === "init_declarator"
          ? field(declarator, "declarator")
          : declarator;
      id = target?.text.replace(/^[&*]+/, "").trim();
      const type = field(n, "type")?.text;
      value =
        type === "set" || type?.startsWith("set<") ? "tree" : kind(type || "");
    } else if (["typed_parameter", "formal_parameter"].includes(n.type)) {
      id = (field(n, "name") || n.namedChild(0))?.text;
      value = kind(field(n, "type")?.text || "");
    } else if (n.type === "assignment_expression") {
      id = field(n, "left")?.text;
      value = kind(field(n, "right")?.text || "");
    }
    if (id && /^(?:self\.)?\w+$/.test(id)) {
      let parent = n.parent;
      while (
        parent &&
        ![
          "function_definition",
          "method_declaration",
          "constructor_declaration",
        ].includes(parent.type)
      ) {
        if (
          [
            "if_statement",
            "for_statement",
            "while_statement",
            "try_statement",
            "else_clause",
          ].includes(parent.type) &&
          types.get(id) !== value
        ) {
          value = "ambiguous";
          break;
        }
        parent = parent.parent;
      }
      types.set(id, value);
    }
  };
  if (language === "python") {
    const method = fn.parent?.type === "decorated_definition" ? fn.parent : fn;
    const owner = method.parent?.parent;
    if (owner?.type === "class_definition") {
      const members = field(owner, "body").namedChildren;
      for (const member of members) {
        if (member.type === "expression_statement") {
          const decl = member.namedChild(0);
          if (
            decl?.type === "assignment" &&
            field(decl, "left")?.type === "identifier"
          ) {
            learn(decl);
            const key = field(decl, "left").text;
            types.set("self." + key, types.get(key));
            types.delete(key);
          }
        }
        if (
          member.type !== "function_definition" ||
          field(member, "name")?.text !== "__init__" ||
          member.id === fn.id
        )
          continue;
        for (const stmt of field(member, "body")?.namedChildren || []) {
          const assignment = stmt.namedChild(0);
          if (
            assignment?.type === "assignment" &&
            pythonField(field(assignment, "left"))
          )
            learn(assignment);
        }
      }
    }
  }
  params.forEach(learn);
  return {
    learn,
    get(n) {
      if (constantString(n)) return "literal";
      const attr = pythonField(n);
      if (attr) return types.get(attr) || "untyped";
      return n?.type === "identifier" ? types.get(n.text) : kind(n?.text || "");
    },
  };
}
function cacheMode(fn) {
  if (fn.parent?.type !== "decorated_definition") return;
  for (const d of fn.parent.namedChildren.filter(
    (n) => n.type === "decorator",
  )) {
    const text = d.text.replace(/\s+/g, "").replace(/^@functools\./, "@");
    if (
      text === "@cache" ||
      /^@lru_cache(?:\((?:maxsize=)?None(?:,typed=(?:True|False))?\))?$/.test(
        text,
      ) ||
      text === "@lru_cache()"
    )
      return "memo";
    if (text.startsWith("@lru_cache(")) return "bounded";
  }
}
module.exports = { collections, cacheMode };
