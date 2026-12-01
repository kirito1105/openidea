import type { Text } from "@codemirror/state";
import type { SyntaxNode, Tree } from "@lezer/common";
import type { SemanticTokens } from "@/platform/ipc";
import { registerLanguageSemantics, type LanguageSemantics, type SemanticRange } from "../languages";
import { packageDeclaration, syntacticColor } from "./fallback";
import { goSyntaxRanges } from "./syntax";

// A selector is a callee only at its selected name, and a call's arguments
// are separate from the callee. Follow the base through type arguments.
function isCallTarget(name: SyntaxNode, allowTypeArgs = false): boolean {
  let expr = name;
  if (expr.name === "FieldName" && expr.parent?.name === "SelectorExpr") expr = expr.parent;
  while (expr.parent) {
    const parent = expr.parent;
    switch (parent.name) {
      case "CallExpr":
        return parent.firstChild?.from === expr.from;
      case "ParameterizedExpr":
      case "IndexExpr":
        if (!allowTypeArgs || parent.firstChild?.from !== expr.from) return false;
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

function isMethodReceiver(name: SyntaxNode, doc: Text, declaration: boolean): boolean {
  const spelling = doc.sliceString(name.from, name.to);
  for (let scope = name.parent; scope; scope = scope.parent) {
    if (scope.name === "MethodDecl") {
      const receiver = scope.getChild("Parameters")?.getChild("Parameter")?.getChild("DefName");
      return (
        !!receiver &&
        (declaration ? receiver.from === name.from : doc.sliceString(receiver.from, receiver.to) === spelling)
      );
    }
    if (scope.name !== "FunctionLiteral" || declaration) continue;
    // Parameters come into scope in the function body, after any references in the signature.
    const body = scope.getChild("Block");
    if (!body || name.from < body.from) continue;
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
  return false;
}

const definedTypes = new Set(["type", "struct", "interface"]);
const scopedStatements = new Set(["IfStatement", "ForStatement", "SwitchStatement", "TypeSwitchStatement"]);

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

function scopeDeclared(name: SyntaxNode | undefined): boolean {
  if (name?.name !== "DefName") return false;
  for (let parent = name.parent; parent; parent = parent.parent) {
    if (scopedStatements.has(parent.name)) return true;
  }
  return false;
}

function caseEnd(header: SyntaxNode): number {
  for (let next = header.nextSibling; next; next = next.nextSibling) {
    if (next.name === "Case") return next.from;
  }
  return header.parent!.to;
}

type BindingScope = { from: number; to: number };

function bindingScopes(name: SyntaxNode, isVariable: boolean): BindingScope[] {
  const declaration = name.parent;
  if (!declaration) return [];
  if (declaration.name === "TypeSwitchStatement") {
    // Each case has its own binding, and the guard's name is unavailable in the header.
    const cases = declaration.getChild("SwitchBlock")?.getChildren("Case") ?? [];
    return cases.map((header) => ({ from: header.to, to: caseEnd(header) }));
  }
  const start = isVariable ? declaration.to : name.from;
  for (let child = declaration, scope = child.parent; scope; child = scope, scope = scope.parent) {
    if (scope.name === "Case") return [{ from: scope.to, to: caseEnd(scope) }];
    if (scope.name === "SwitchBlock" || scope.name === "SelectBlock") {
      return [{ from: start, to: caseEnd(child) }];
    }
    if (scope.name === "Block" || scopedStatements.has(scope.name)) {
      return [{ from: start, to: scope.to }];
    }
    if (scope.name === "SourceFile" && !isVariable) return [{ from: scope.from, to: scope.to }];
  }
  return [];
}

type Binding = BindingScope & { role: string | undefined };

const signatureScopes = new Set(["FunctionDecl", "MethodDecl", "FunctionLiteral", "TypeSpec"]);

function signatureBindingScope(name: SyntaxNode): BindingScope | undefined {
  for (let parent = name.parent; parent; parent = parent.parent) {
    if (parent.name === "FunctionType" || parent.name === "MethodElem") return undefined;
    if (signatureScopes.has(parent.name))
      return parent.name === "TypeSpec" ? parent : (parent.getChild("Block") ?? undefined);
  }
  return undefined;
}

function importedNameBindings(tree: Tree, doc: Text, tokens: SemanticTokens, declarationMask: number) {
  const imported = new Map<string, BindingScope[]>();
  const { data, tokenTypes } = tokens;
  const namespace = tokenTypes.indexOf("namespace");
  if (namespace < 0) return imported;

  // The server reports the real name even when it occurs inside an import path.
  for (let i = 0; i + 4 < data.length; i += 5) {
    if (data[i + 3] !== namespace) continue;
    const row = data[i]! + 1;
    if (row < 1 || row > doc.lines) continue;
    const from = doc.line(row).from + data[i + 1]!;
    const name = tree.resolveInner(from, 1);
    if (name.parent?.name === "ImportSpec") imported.set(doc.sliceString(from, from + data[i + 2]!), []);
  }
  if (!imported.size) return imported;

  for (let i = 0; i + 4 < data.length; i += 5) {
    if ((data[i + 4]! & declarationMask) === 0) continue;
    const type = tokenTypes[data[i + 3]!];
    if (type !== "variable" && type !== "parameter" && type !== "type" && type !== "typeParameter") continue;
    const row = data[i]! + 1;
    if (row < 1 || row > doc.lines) continue;
    const from = doc.line(row).from + data[i + 1]!;
    const scopes = imported.get(doc.sliceString(from, from + data[i + 2]!));
    if (!scopes) continue;
    const name = tree.resolveInner(from, 1);
    if (type === "parameter" || type === "typeParameter") {
      const scope = signatureBindingScope(name);
      if (scope) scopes.push(scope);
    } else if (name.name === "DefName") {
      scopes.push(...bindingScopes(name, type === "variable"));
    } else {
      // Keep the server's answer if the parser could not locate a declaration.
      scopes.push({ from, to: doc.length });
    }
  }
  return imported;
}

function symbolKinds(tree: Tree, doc: Text, tokens?: SemanticTokens): Map<string, string> {
  const kinds = packageConstantReferences(tree, doc);
  const variable = tokens?.tokenTypes.indexOf("variable") ?? -1;
  const typeName = tokens?.tokenTypes.indexOf("type") ?? -1;
  if (!tokens || (variable < 0 && typeName < 0)) return kinds;

  const { data, tokenModifiers } = tokens;
  const mask = (...names: string[]) =>
    names.reduce((bits, name) => {
      const bit = tokenModifiers.indexOf(name);
      return bit < 0 ? bits : bits | (1 << bit);
    }, 0);
  const declarationMask = mask("definition", "declaration");
  const shadowingMask = mask("shadowing");
  const nonLocalMask = mask("readonly", "constant", "static", "defaultLibrary", "global");
  const typeShapeMask = mask("struct", "interface");
  const variableBindings = new Map<string, Binding[]>();
  const typeBindings = new Map<string, Binding[]>();
  const references: number[] = [];
  let importedBindings: Map<string, BindingScope[]> | undefined;
  let hasColoredBinding = false;

  // gopls provides scope information on definitions, and reports the underlying
  // shape of types. Attach the declaration-based roles to each visible binding.
  for (let i = 0; i + 4 < data.length; i += 5) {
    const mods = data[i + 4]!;
    const isVariable = data[i + 3] === variable;
    if (!isVariable && (data[i + 3] !== typeName || (mods & typeShapeMask) === 0)) continue;
    if ((mods & nonLocalMask) !== 0) continue;
    const row = data[i]! + 1;
    if (row < 1 || row > doc.lines) continue;
    const line = doc.line(row);
    const from = line.from + data[i + 1]!;
    const to = from + data[i + 2]!;
    if (from < line.from || from >= to || to > line.to) continue;
    if ((mods & declarationMask) === 0) {
      references.push(from, to, data[i + 3]!);
      continue;
    }
    const name = tree.resolveInner(from, 1);
    if (name.name !== "DefName" || name.from !== from || name.to !== to) continue;
    const spelling = doc.sliceString(from, to);
    if (spelling === "_") continue;
    let role: string | undefined;
    if (isVariable) {
      if (packageDeclaration(name)) continue;
      if ((mods & shadowingMask) !== 0) {
        importedBindings ??= importedNameBindings(tree, doc, tokens, declarationMask);
        const scopes = importedBindings.get(spelling);
        if (scopes && !scopes.some((scope) => scope.from <= from && to <= scope.to)) {
          kinds.set(`${from}:${to}`, "shadows-import");
        } else role = "shadowing";
      }
      if (!role && scopeDeclared(name)) role = "scope-variable";
    } else {
      const spec = name.parent;
      if (spec?.name !== "TypeSpec") continue;
      if (!spec.getChild("StructType") && !spec.getChild("InterfaceType")) role = "type-spec-reference";
    }
    if (role) hasColoredBinding = true;
    const bindings = isVariable ? variableBindings : typeBindings;
    let definitions = bindings.get(spelling);
    if (!definitions) bindings.set(spelling, (definitions = []));
    for (const scope of bindingScopes(name, isVariable)) definitions.push({ ...scope, role });
  }
  if (!hasColoredBinding) return kinds;

  for (let i = 0; i < references.length; i += 3) {
    const from = references[i]!;
    const to = references[i + 1]!;
    const isVariable = references[i + 2] === variable;
    const candidates = (isVariable ? variableBindings : typeBindings).get(doc.sliceString(from, to));
    if (!candidates?.some(({ role }) => role)) continue;
    if (!isVariable) {
      const name = tree.resolveInner(from, 1);
      if (name.name === "FieldName" || name.parent?.name === "QualifiedType") continue;
    }
    let binding: Binding | undefined;
    for (const candidate of candidates) {
      if (candidate.from <= from && to <= candidate.to && (!binding || candidate.from > binding.from)) {
        binding = candidate;
      }
    }
    if (binding?.role) kinds.set(`${from}:${to}`, binding.role);
  }
  return kinds;
}

function goVariableRole(
  name: SyntaxNode | undefined,
  doc: Text,
  modifiers: readonly string[],
  declaration: boolean,
  exported: boolean,
  atPackage: boolean,
  kind: string | undefined,
): string | undefined {
  if (modifiers.includes("defaultLibrary")) {
    return name && doc.sliceString(name.from, name.to) !== "nil" && modifiers.includes("readonly")
      ? "builtin-constant"
      : undefined;
  }
  if (modifiers.includes("readonly")) {
    return constantRole(atPackage || name?.name === "FieldName", exported);
  }
  if (modifiers.includes("constant")) return undefined;
  if (name && isCallTarget(name))
    return atPackage ? (exported ? "exported-variable-call" : "package-variable-call") : "local-variable-call";
  if (atPackage) return exported ? "exported-variable" : "package-variable";
  if (kind === "shadowing" || (kind !== "shadows-import" && modifiers.includes("shadowing"))) return "shadowing";
  if ((declaration && scopeDeclared(name)) || kind === "scope-variable") return "scope-variable";
  return undefined;
}

const goSemantics: LanguageSemantics = {
  symbolKinds,
  syntaxRanges: goSyntaxRanges,
  fallbackRanges(tree, doc) {
    const ranges: SemanticRange[] = [];
    tree.iterate({
      enter({ name, from, to, node }) {
        const className = syntacticColor(node, doc);
        if (className) {
          ranges.push({ from, to, className, source: "fallback" });
        } else if (name === "DefName" && node.parent?.name === "ConstSpec") {
          const role = constantRole(packageDeclaration(node), /^\p{Lu}/u.test(doc.sliceString(from, from + 2)));
          ranges.push({ from, to, className: `cm-sem-go-${role}`, source: "fallback" });
        } else if (name === "LabelName") {
          ranges.push({ from, to, className: "cm-sem-go-label", source: "fallback" });
        } else if (name === "VariableName" && !isCallTarget(node, true)) {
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
    if (
      (type === "variable" || type === "parameter") &&
      !declaration &&
      name?.name === "DefName" &&
      name.parent?.getChild(":=") &&
      doc.sliceString(name.from, name.to) !== "_"
    ) {
      add("short-reassignment");
      return;
    }
    if (type === "variable") {
      const readonly = modifiers.includes("readonly");
      const atPackage =
        modifiers.includes("static") || packageDeclaration(name) || (readonly && kind === "package-constant");
      if (readonly && !classes.includes("cm-sem-constant")) classes.push("cm-sem-constant");
      else if (atPackage && !classes.includes("cm-sem-constant")) classes.push("cm-sem-global");
      if (!atPackage && !builtin && !classes.includes("cm-sem-constant")) classes.unshift("cm-sem-variable");
      const role = goVariableRole(name, doc, modifiers, declaration, exported, atPackage, kind);
      if (role) add(role);
    }
    if (type === "parameter") {
      if (name?.from === from && isMethodReceiver(name, doc, declaration)) add("receiver");
    }
    if (definedTypes.has(type) && builtin && !declaration) add("builtin-type-reference");
    if (definedTypes.has(type) && !builtin) {
      if (declaration) add("type-declaration");
      const spec = declaration && name?.parent?.name === "TypeSpec" ? name.parent : undefined;
      const shape = spec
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
      if (shape && kind !== "type-spec-reference") {
        add((exported ? "exported-" : "local-") + shape + (declaration ? "" : "-reference"));
      }
    }
    if (type === "label") add("label");
    if (type === "property") {
      if (name && isCallTarget(name)) add(exported ? "exported-field-call" : "field-call");
      else add(exported ? "exported-field" : "local-field");
    }
    if (type === "function" || type === "method") {
      const call = name?.from === from && isCallTarget(name, true);
      const asValue = !declaration && name?.from === from && !call;
      if (asValue) add("function-value");
      if (builtin) add(call ? "builtin-function-call" : "builtin-function");
      else if (exported) add(declaration || asValue ? "exported-function" : "exported-function-call");
    }
  },
  isLocal: ({ type, modifiers }) => type === "parameter" || (type === "variable" && !modifiers.includes("readonly")),
};

registerLanguageSemantics("go", goSemantics);
