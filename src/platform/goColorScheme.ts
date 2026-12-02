/** GoLand's Go color settings, in the order of GoColorsAndFontsPage. */
export const GO_COLOR_ITEMS = [
  ["GO_KEYWORD", "keyword", "Keyword", "keyword"],
  ["GO_IDENTIFIER", "plainIdentifier", "Identifier", "go-plain-identifier", "go-default-variable"],
  ["GO_NUMBER", "number", "Number", "number"],
  ["GO_BAD_TOKEN", "badCharacter", "Bad character", "go-bad-character", "invalid"],
  ["GO_STRING", "string", "String › Text", "string"],
  ["GO_VALID_STRING_ESCAPE", "escape", "String › Valid escape", "escape"],
  ["GO_INVALID_STRING_ESCAPE", "invalidEscape", "String › Invalid escape", "go-invalid-escape", "invalid"],
  ["GO_LINE_COMMENT", "lineComment", "Comments › Line comment", "comment"],
  ["GO_BLOCK_COMMENT", "blockComment", "Comments › Block comment", "go-block-comment", "go-default-comment"],
  ["GO_COMMENT_KEYWORD", "docCommentTag", "Comments › Comment keyword", "doc-comment-tag"],
  [
    "GO_COMMENT_REFERENCE",
    "commentReference",
    "Comments › Comment reference",
    "go-comment-reference",
    "go-default-comment",
  ],
  ["GO_BUILD_TAG", "buildTag", "Comments › Build constraints › Tag", "go-build-tag", "go-plain-identifier"],
  [
    "GO_BUILD_PAREN",
    "buildParentheses",
    "Comments › Build constraints › Parentheses",
    "go-build-parentheses",
    "go-parentheses",
  ],
  ["GO_BUILD_OPERATOR", "buildOperator", "Comments › Build constraints › Operators", "go-build-operator", "punct"],
  ["GO_SEMICOLON", "semicolon", "Braces and operators › Semicolon", "go-semicolon", "go-default-punct"],
  ["GO_COLON", "colon", "Braces and operators › Colon", "go-colon", "go-default-punct"],
  ["GO_COMMA", "comma", "Braces and operators › Comma", "go-comma", "go-default-punct"],
  ["GO_DOT", "dot", "Braces and operators › Dot", "go-dot", "go-default-punct"],
  ["GO_OPERATOR", "operator", "Braces and operators › Operator", "punct"],
  ["GO_BRACKET", "brackets", "Braces and operators › Brackets", "go-brackets", "go-default-punct"],
  ["GO_BRACES", "braces", "Braces and operators › Braces", "go-braces", "go-default-punct"],
  ["GO_PARENTHESES", "parentheses", "Braces and operators › Parentheses", "go-parentheses", "go-default-punct"],
  [
    "GO_BUILTIN_TYPE_REFERENCE",
    "predefinedType",
    "References › Type references › Builtin type reference",
    "go-builtin-type-reference",
    "go-default-type",
  ],
  ["GO_TYPE_REFERENCE", "className", "References › Type references › Type specification", "go-type", "type"],
  [
    "GO_EXPORTED_INTERFACE_REFERENCE",
    "exportedInterfaceReference",
    "References › Type references › Package exported interface",
    "go-exported-interface-reference",
    "go-type",
  ],
  [
    "GO_EXPORTED_STRUCT_REFERENCE",
    "exportedStructReference",
    "References › Type references › Package exported struct",
    "go-exported-struct-reference",
    "go-type",
  ],
  [
    "GO_LOCAL_INTERFACE_REFERENCE",
    "localInterfaceReference",
    "References › Type references › Package local interface",
    "go-local-interface-reference",
    "go-type",
  ],
  [
    "GO_LOCAL_STRUCT_REFERENCE",
    "localStructReference",
    "References › Type references › Package local struct",
    "go-local-struct-reference",
    "go-type",
  ],
  [
    "GO_BUILTIN_FUNCTION_CALL",
    "predefinedFunction",
    "References › Function calls › Builtin function call",
    "go-builtin-function-call",
    "go-default-function-call",
  ],
  [
    "GO_EXPORTED_FUNCTION_CALL",
    "exportedFunctionCall",
    "References › Function calls › Exported function call",
    "go-exported-function-call",
    "go-default-go-call",
  ],
  [
    "GO_LOCAL_FUNCTION_CALL",
    "functionCall",
    "References › Function calls › Local function call",
    "go-call",
    "function-call",
  ],
  [
    "GO_PACKAGE_EXPORTED_VARIABLE_CALL",
    "exportedVariableCall",
    "References › Variable calls › Exported variable call",
    "go-exported-variable-call",
    "go-default-function-call",
  ],
  [
    "GO_PACKAGE_LOCAL_VARIABLE_CALL",
    "packageVariableCall",
    "References › Variable calls › Package local variable call",
    "go-package-variable-call",
    "go-default-function-call",
  ],
  [
    "GO_LOCAL_VARIABLE_CALL",
    "localVariableCall",
    "References › Variable calls › Local variable call",
    "go-local-variable-call",
    "go-default-function-call",
  ],
  [
    "GO_STRUCT_LOCAL_MEMBER_CALL",
    "fieldCall",
    "References › Variable calls › Struct local member call",
    "go-field-call",
    "go-default-function-call",
  ],
  [
    "GO_STRUCT_EXPORTED_MEMBER_CALL",
    "exportedFieldCall",
    "References › Variable calls › Struct exported member call",
    "go-exported-field-call",
    "go-default-function-call",
  ],
  ["GO_PACKAGE", "packageReference", "Declarations › Package", "go-package", "namespace"],
  ["GO_METHOD_RECEIVER", "receiver", "Declarations › Method receiver", "go-receiver", "go-default-variable"],
  ["GO_FUNCTION_PARAMETER", "parameter", "Declarations › Function parameter", "param"],
  ["GO_LABEL", "label", "Declarations › Label", "go-label", "go-default-variable"],
  [
    "GO_TYPE_SPECIFICATION",
    "typeDeclaration",
    "Declarations › Types › Type specification",
    "go-type-declaration",
    "go-default-go-type",
  ],
  [
    "GO_PACKAGE_EXPORTED_INTERFACE",
    "exportedInterface",
    "Declarations › Types › Package exported interface",
    "go-exported-interface",
    "go-default-go-type",
  ],
  [
    "GO_PACKAGE_EXPORTED_STRUCT",
    "exportedStruct",
    "Declarations › Types › Package exported struct",
    "go-exported-struct",
    "go-default-go-type",
  ],
  [
    "GO_PACKAGE_LOCAL_INTERFACE",
    "localInterface",
    "Declarations › Types › Package local interface",
    "go-local-interface",
    "go-default-go-type",
  ],
  [
    "GO_PACKAGE_LOCAL_STRUCT",
    "localStruct",
    "Declarations › Types › Package local struct",
    "go-local-struct",
    "go-default-go-type",
  ],
  ["GO_TAG_KEY", "tagKey", "Declarations › Struct tags › Key", "go-tag-key", "go-plain-identifier"],
  ["GO_TAG_COLON", "tagColon", "Declarations › Struct tags › Colon", "go-tag-colon", "go-colon"],
  ["GO_TAG_VALUE", "tagValue", "Declarations › Struct tags › Value", "go-tag-value", "string"],
  ["GO_TAG_TEXT", "tagText", "Declarations › Struct tags › Arbitrary text", "go-tag-text", "go-default-comment"],
  [
    "GO_BUILTIN_CONSTANT",
    "builtinConstant",
    "Declarations › Constants › Builtin constant",
    "go-builtin-constant",
    "constant",
  ],
  [
    "GO_PACKAGE_EXPORTED_CONSTANT",
    "exportedConstant",
    "Declarations › Constants › Package exported constant",
    "go-exported-constant",
    "constant",
  ],
  [
    "GO_PACKAGE_LOCAL_CONSTANT",
    "packageConstant",
    "Declarations › Constants › Package local constant",
    "go-package-constant",
    "constant",
  ],
  ["GO_LOCAL_CONSTANT", "constant", "Declarations › Constants › Local constant", "go-local-constant", "constant"],
  ["GO_BUILTIN_VARIABLE", "predefined", "Declarations › Variables › Builtin variable", "builtin"],
  [
    "GO_PACKAGE_EXPORTED_VARIABLE",
    "exportedVariable",
    "Declarations › Variables › Package exported variable",
    "go-exported-variable",
    "global",
  ],
  [
    "GO_PACKAGE_LOCAL_VARIABLE",
    "globalVariable",
    "Declarations › Variables › Package local variable",
    "go-package-variable",
    "go-default-variable",
  ],
  ["GO_LOCAL_VARIABLE", "identifier", "Declarations › Variables › Local variable", "variable"],
  [
    "GO_SCOPE_VARIABLE",
    "scopeVariable",
    "Declarations › Variables › Scope declared variable",
    "go-scope-variable",
    "go-default-variable",
  ],
  [
    "GO_REASSIGNMENT_IN_SHORT_VAR_DECLARATION",
    "shortReassignment",
    "Declarations › Variables › Reassignment in short variable declaration",
    "go-short-reassignment",
    "go-default-variable",
  ],
  [
    "GO_SHADOWING_VARIABLE",
    "shadowing",
    "Declarations › Variables › Shadowing variable",
    "go-shadowing",
    "go-default-variable",
  ],
  [
    "GO_STRUCT_LOCAL_MEMBER",
    "field",
    "Declarations › Variables › Struct local member",
    "go-local-field",
    "go-default-variable",
  ],
  [
    "GO_STRUCT_EXPORTED_MEMBER",
    "exportedField",
    "Declarations › Variables › Struct exported member",
    "go-exported-field",
    "global",
  ],
  [
    "GO_BUILTIN_FUNCTION",
    "builtinFunction",
    "Declarations › Functions › Builtin function",
    "go-builtin-function",
    "go-default-function",
  ],
  [
    "GO_EXPORTED_FUNCTION",
    "exportedFunctionDeclaration",
    "Declarations › Functions › Exported function",
    "go-exported-function",
    "go-default-function",
  ],
  ["GO_LOCAL_FUNCTION", "functionDeclaration", "Declarations › Functions › Package local function", "function"],
] as const satisfies readonly (readonly [key: string, id: string, name: string, token: string, inherit?: string])[];

const fallbacks = new Map<string, string>(
  GO_COLOR_ITEMS.flatMap(([, , , token, fallback]) => (fallback ? [[token, fallback]] : [])),
);
const defaultPrefix = "go-default-";
const defaults = [...new Set(fallbacks.values())].filter((token) => token.startsWith(defaultPrefix));
const styleDefaults = [
  ["", "var(--fg-editor)"],
  ["-bold", "var(--fw-code, 400)"],
  ["-italic", "normal"],
  ["-bg", "transparent"],
  ["-effect", "none"],
] as const;

/** Capture shared styles before the editor or settings preview applies Go overrides. */
export function goDefaultDeclarations(read: (variable: string, fallback: string) => string): [string, string][] {
  return defaults.flatMap((alias) =>
    styleDefaults.map<[string, string]>(([suffix, fallback]) => [
      `--syn-${alias}${suffix}`,
      read(
        `--syn-${alias.slice(defaultPrefix.length)}${suffix}`,
        alias === "go-default-comment" && suffix === "-italic" ? read("--syn-comment-style", fallback) : fallback,
      ),
    ]),
  );
}

export function goColorFallbacks(token: string): string[] {
  const result: string[] = [];
  let next = fallbacks.get(token);
  while (next) {
    result.push(next);
    if (next.startsWith(defaultPrefix)) {
      // A standalone editor with no Go overrides can read the shared variable directly.
      result.push(next.slice(defaultPrefix.length));
      break;
    }
    next = fallbacks.get(next);
  }
  return result;
}
