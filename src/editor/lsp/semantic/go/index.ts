import type { SyntaxNode } from "@lezer/common";
import { registerLanguageSemantics, type LanguageSemantics } from "../languages";

// A selector is a callee only at its selected name, and a call's arguments
// are separate from the callee. Follow the base through type arguments.
function isCallTarget(name: SyntaxNode): boolean {
  let expr = name;
  if (expr.name === "FieldName" && expr.parent?.name === "SelectorExpr") expr = expr.parent;
  while (expr.parent) {
    const parent = expr.parent;
    switch (parent.name) {
      case "CallExpr":
        return parent.firstChild?.from === expr.from;
      case "ParameterizedExpr":
      case "IndexExpr":
        if (parent.firstChild?.from !== expr.from) return false;
        break;
      case "ParenthesizedExpr":
        break;
      default:
        return false;
    }
    expr = parent;
  }
  return false;
}

const goSemantics: LanguageSemantics = {
  tokenClasses({ type, modifiers, classes, from, tree }) {
    // gopls emits a namespace token for the final component of an implicit
    // import. Inside quotes it is part of the string, even for an aliased path.
    if (type === "namespace" && tree?.resolveInner(from, 1).name === "String") {
      classes.length = 0;
    }
    if (type === "variable") {
      if (modifiers.includes("readonly") && !classes.includes("cm-sem-constant")) classes.push("cm-sem-constant");
      else if (modifiers.includes("static") && !classes.includes("cm-sem-constant")) classes.push("cm-sem-global");
    }
    if ((type === "function" || type === "method") && !classes.includes("cm-sem-declaration")) {
      const name = tree?.resolveInner(from, 1);
      if (name?.from === from && !isCallTarget(name)) classes.push("cm-sem-go-function-value");
    }
  },
  isLocal: ({ type, modifiers }) => type === "parameter" || (type === "variable" && !modifiers.includes("readonly")),
};

registerLanguageSemantics("go", goSemantics);
