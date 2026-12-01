import type { Text } from "@codemirror/state";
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

function isMethodReceiver(name: SyntaxNode, doc: Text): boolean {
  const spelling = doc.sliceString(name.from, name.to);
  for (let scope = name.parent; scope; scope = scope.parent) {
    if (scope.name === "MethodDecl") {
      const receiver = scope.getChild("Parameters")?.getChild("Parameter")?.getChild("DefName");
      return !!receiver && doc.sliceString(receiver.from, receiver.to) === spelling;
    }
    if (scope.name === "FunctionLiteral" || scope.name === "FunctionType") {
      const declaresName = scope
        .getChildren("Parameters")
        .some((parameters) =>
          parameters
            .getChildren("Parameter")
            .some((parameter) =>
              parameter.getChildren("DefName").some((decl) => doc.sliceString(decl.from, decl.to) === spelling),
            ),
        );
      if (declaresName) return false;
    }
  }
  return false;
}

const definedTypes = new Set(["type", "struct", "interface"]);
const goSemantics: LanguageSemantics = {
  tokenClasses({ type, modifiers, classes, from, doc, tree }) {
    // gopls emits a namespace token for the final component of an implicit
    // import. Inside quotes it is part of the string, even for an aliased path.
    if (type === "namespace" && tree?.resolveInner(from, 1).name === "String") {
      classes.length = 0;
    }
    if (type === "variable") {
      if (modifiers.includes("readonly") && !classes.includes("cm-sem-constant")) classes.push("cm-sem-constant");
      else if (modifiers.includes("static") && !classes.includes("cm-sem-constant")) classes.push("cm-sem-global");
    }
    if (type === "parameter") {
      const name = tree?.resolveInner(from, 1);
      if (name?.from === from && isMethodReceiver(name, doc)) {
        classes.push("cm-sem-go-receiver");
        return;
      }
    }
    if ((type === "variable" || type === "parameter") && modifiers.includes("shadowing")) {
      classes.push("cm-sem-go-shadowing");
    }
    if (definedTypes.has(type) && classes.includes("cm-sem-declaration")) classes.push("cm-sem-go-type-declaration");
    if (type === "label") classes.push("cm-sem-go-label");
    const exported = /^\p{Lu}/u.test(doc.sliceString(from, from + 2));
    if (type === "property" && exported) classes.push("cm-sem-go-exported-field");
    if (type === "function" || type === "method") {
      const declaration = classes.includes("cm-sem-declaration");
      const name = tree?.resolveInner(from, 1);
      const asValue = !declaration && name?.from === from && !isCallTarget(name);
      if (asValue) classes.push("cm-sem-go-function-value");
      if (exported) {
        classes.push(declaration || asValue ? "cm-sem-go-exported-function" : "cm-sem-go-exported-function-call");
      }
    }
  },
  isLocal: ({ type, modifiers }) => type === "parameter" || (type === "variable" && !modifiers.includes("readonly")),
};

registerLanguageSemantics("go", goSemantics);
