import type { Text } from "@codemirror/state";
import type { SyntaxNode, Tree } from "@lezer/common";
import { registerLanguageSemantics, type LanguageSemantics, type SemanticRange } from "../languages";
import { goSyntaxRanges } from "./syntax";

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
const scopedStatements = new Set(["IfStatement", "ForClause", "SwitchStatement", "TypeSwitchStatement"]);

function packageDeclaration(node: SyntaxNode | undefined): boolean {
  if (node?.name !== "DefName") return false;
  let parent = node.parent;
  if (parent?.name === "VarSpec" || parent?.name === "ConstSpec") {
    parent = parent.parent;
    if (parent?.name === "SpecList") parent = parent.parent;
  }
  return (parent?.name === "VarDecl" || parent?.name === "ConstDecl") && parent.parent?.name === "SourceFile";
}

// gopls marks constants as readonly but only gives package variables the static modifier.
function packageConstantReferences(tree: Tree, doc: Text): Map<string, string> {
  const packageNames = new Map<string, { from: number; to: number }[]>();
  const decls = tree.topNode.getChildren("ConstDecl");
  for (const decl of decls) {
    for (const spec of (decl.getChild("SpecList") ?? decl).getChildren("ConstSpec")) {
      for (const name of spec.getChildren("DefName")) packageNames.set(doc.sliceString(name.from, name.to), []);
    }
  }

  const kinds = new Map<string, string>();
  if (!packageNames.size) return kinds;
  const references: { from: number; to: number; shadows: { from: number; to: number }[] }[] = [];
  tree.iterate({
    enter({ name, from, to, node }) {
      if (name !== "VariableName" && name !== "DefName") return;
      const shadows = packageNames.get(doc.sliceString(from, to));
      if (!shadows) return;
      if (name === "VariableName") {
        references.push({ from, to, shadows });
      } else if (node.parent?.name === "ConstSpec" && !packageDeclaration(node)) {
        for (let child = node.parent, scope = child.parent; scope; child = scope, scope = scope.parent) {
          if (scope.name === "Block" || scope.name === "Case") {
            shadows.push({ from: node.parent.to, to: scope.to });
            break;
          }
          if (scope.name === "SwitchBlock" || scope.name === "SelectBlock") {
            // The parser puts case headers and their statements beside one another.
            let next = child.nextSibling;
            while (next && next.name !== "Case") next = next.nextSibling;
            shadows.push({ from: node.parent.to, to: next?.from ?? scope.to });
            break;
          }
        }
      }
    },
  });
  for (const { from, to, shadows } of references) {
    if (!shadows.some((scope) => scope.from <= from && to <= scope.to)) kinds.set(`${from}:${to}`, "package-constant");
  }
  return kinds;
}

function constantRole(atPackage: boolean, exported: boolean): string {
  if (!atPackage) return "local-constant";
  return exported ? "exported-constant" : "package-constant";
}

function goVariableRole(
  name: SyntaxNode | undefined,
  doc: Text,
  modifiers: readonly string[],
  declaration: boolean,
  exported: boolean,
  atPackage: boolean,
): string | undefined {
  const callable = name && isCallTarget(name);
  if (modifiers.includes("defaultLibrary")) {
    return name && doc.sliceString(name.from, name.to) !== "nil" && modifiers.includes("readonly")
      ? "builtin-constant"
      : undefined;
  }
  if (modifiers.includes("readonly")) {
    return constantRole(atPackage || name?.name === "FieldName", exported);
  }
  if (callable)
    return atPackage ? (exported ? "exported-variable-call" : "package-variable-call") : "local-variable-call";
  if (atPackage) return exported ? "exported-variable" : undefined;
  const parent = name?.parent;
  if (name?.name === "DefName" && parent?.getChild(":=")) {
    if (!declaration) return "short-reassignment";
    if (
      parent.name === "RangeClause" ||
      parent.name === "ReceiveStatement" ||
      parent.name === "TypeSwitchStatement" ||
      scopedStatements.has(parent.parent?.name ?? "")
    ) {
      return "scope-variable";
    }
  }
  return undefined;
}

const goSemantics: LanguageSemantics = {
  symbolKinds: packageConstantReferences,
  syntaxRanges: goSyntaxRanges,
  fallbackRanges(tree, doc) {
    const ranges: SemanticRange[] = [];
    tree.iterate({
      enter({ name, from, to, node }) {
        if (name === "DefName" && node.parent?.name === "PackageClause") {
          ranges.push({ from, to, className: "cm-sem-namespace", source: "fallback" });
        } else if (name === "DefName" && node.parent?.name === "ConstSpec") {
          const role = constantRole(packageDeclaration(node), /^\p{Lu}/u.test(doc.sliceString(from, from + 2)));
          ranges.push({ from, to, className: `cm-sem-go-${role}`, source: "fallback" });
        } else if (name === "LabelName") {
          ranges.push({ from, to, className: "cm-sem-go-label", source: "fallback" });
        } else if (name === "VariableName" && !isCallTarget(node)) {
          ranges.push({ from, to, className: "cm-sem-go-plain-identifier", source: "fallback" });
        }
      },
    });
    return ranges;
  },
  tokenClasses({ type, modifiers, kind, classes, from, doc, tree }) {
    const name = tree?.resolveInner(from, 1);
    const exported = /^\p{Lu}/u.test(doc.sliceString(from, from + 2));
    const declaration = classes.includes("cm-sem-declaration");
    const builtin = modifiers.includes("defaultLibrary");
    const add = (role: string) => classes.push("cm-sem-go-" + role);

    // The final component of an implicit import is still inside a quoted string.
    if (type === "namespace" && name?.name === "String") {
      classes.length = 0;
      return;
    }
    if (type === "variable") {
      const readonly = modifiers.includes("readonly");
      const atPackage =
        modifiers.includes("static") || packageDeclaration(name) || (readonly && kind === "package-constant");
      if (readonly && !classes.includes("cm-sem-constant")) classes.push("cm-sem-constant");
      else if (atPackage && !classes.includes("cm-sem-constant")) classes.push("cm-sem-global");
      const role = goVariableRole(name, doc, modifiers, declaration, exported, atPackage);
      if (role) add(role);
    }
    if (type === "parameter") {
      if (name?.from === from && isMethodReceiver(name, doc)) {
        add("receiver");
        return;
      }
      if (name && isCallTarget(name)) add("local-variable-call");
    }
    if ((type === "variable" || type === "parameter") && modifiers.includes("shadowing")) add("shadowing");
    if (definedTypes.has(type) && !builtin) {
      if (declaration) add("type-declaration");
      const spec = declaration && name?.parent?.name === "TypeSpec" ? name.parent : undefined;
      const kind = spec
        ? spec.getChild("StructType")
          ? "struct"
          : spec.getChild("InterfaceType")
            ? "interface"
            : undefined
        : type === "struct" || modifiers.includes("struct")
          ? "struct"
          : type === "interface" || modifiers.includes("interface")
            ? "interface"
            : undefined;
      if (kind) add((exported ? "exported-" : "local-") + kind + (declaration ? "" : "-reference"));
    }
    if (type === "label") add("label");
    if (type === "property") {
      if (name && isCallTarget(name)) add(exported ? "exported-field-call" : "field-call");
      else if (exported) add("exported-field");
    }
    if (type === "function" || type === "method") {
      const asValue = !declaration && name?.from === from && !isCallTarget(name);
      if (asValue) add("function-value");
      if (builtin && asValue) add("builtin-function");
      else if (exported) add(declaration || asValue ? "exported-function" : "exported-function-call");
    }
  },
  isLocal: ({ type, modifiers }) => type === "parameter" || (type === "variable" && !modifiers.includes("readonly")),
};

registerLanguageSemantics("go", goSemantics);
