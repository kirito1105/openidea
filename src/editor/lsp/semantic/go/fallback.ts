import type { Text } from "@codemirror/state";
import type { SyntaxNode } from "@lezer/common";

const literalTypes = new Set([
  "ArrayType",
  "SliceType",
  "MapType",
  "ChannelType",
  "StructType",
  "InterfaceType",
  "FunctionType",
]);

export function packageDeclaration(node: SyntaxNode | undefined): boolean {
  if (node?.name !== "DefName") return false;
  let declaration = node.parent;
  if (declaration?.name === "VarSpec" || declaration?.name === "ConstSpec") {
    declaration = declaration.parent;
    if (declaration?.name === "SpecList") declaration = declaration.parent;
  }
  return (
    (declaration?.name === "VarDecl" || declaration?.name === "ConstDecl") && declaration.parent?.name === "SourceFile"
  );
}

/** Go colors that can be determined without resolving a symbol. */
export function syntacticColor(node: SyntaxNode, doc: Text): string | undefined {
  const parent = node.parent;
  if (!parent) return undefined;
  if (node.name === "VariableName" && parent.name === "QualifiedType") return "cm-sem-namespace";
  if (node.name === "make" || node.name === "new") {
    const argument = parent.getChild("Arguments")?.firstChild?.nextSibling;
    if (argument && literalTypes.has(argument.name)) return "cm-sem-go-builtin-function-call";
  }
  if (node.name !== "DefName" && node.name !== "FieldName") return undefined;
  const exported = /^\p{Lu}/u.test(doc.sliceString(node.from, node.to));

  switch (parent.name) {
    case "PackageClause":
    case "ImportSpec":
      return "cm-sem-namespace";
    case "Parameter": {
      const parameters = parent.parent;
      const method = parameters?.parent;
      const receiver = method?.name === "MethodDecl" && method.getChild("Parameters")?.from === parameters?.from;
      return receiver ? "cm-sem-parameter cm-sem-go-receiver" : "cm-sem-parameter";
    }
    case "VarSpec":
      if (!packageDeclaration(node)) return "cm-sem-variable";
      return exported ? "cm-sem-go-exported-variable" : "cm-sem-go-package-variable";
    case "TypeSpec": {
      const shape = parent.getChild("StructType")
        ? "struct"
        : parent.getChild("InterfaceType")
          ? "interface"
          : undefined;
      return shape ? `cm-sem-go-${exported ? "exported" : "local"}-${shape}` : "cm-sem-go-type-declaration";
    }
    case "FunctionDecl":
    case "MethodDecl":
    case "MethodElem":
      return exported ? "cm-sem-go-exported-function" : "cm-sem-function cm-sem-declaration";
    case "FieldDecl":
      return exported ? "cm-sem-go-exported-field" : "cm-sem-go-local-field";
    default:
      return undefined;
  }
}
