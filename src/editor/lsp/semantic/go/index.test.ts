import { describe, expect, it } from "vitest";
import { Text } from "@codemirror/state";
import { findLanguageDescription, loadSupport } from "@/editor/core/cm/languages";
import { semanticRanges } from "../index";

const doc = Text.of(["name"]);

async function goRoles(source: string, input: [spelling: string, type: string, modifiers?: string[]][]) {
  const support = await loadSupport(findLanguageDescription("Go", "test.go")!);
  const tokenTypes = [...new Set(input.map(([, type]) => type))];
  const tokenModifiers = [...new Set(input.flatMap(([, , modifiers]) => modifiers ?? []))];
  let end = 0;
  const data = input.flatMap(([spelling, type, modifiers = []]) => {
    const from = source.indexOf(spelling, end);
    end = from + spelling.length;
    const bits = modifiers.reduce((mask, modifier) => mask | (1 << tokenModifiers.indexOf(modifier)), 0);
    return [0, from, spelling.length, tokenTypes.indexOf(type), bits];
  });
  const ranges = semanticRanges(
    Text.of([source]),
    { tokenTypes, tokenModifiers, data },
    false,
    "go",
    support!.language.parser.parse(source),
  );
  return data
    .filter((_, index) => index % 5 === 1)
    .map((from) => {
      const range = ranges.find((range) => range.from === from && range.source === undefined);
      return (
        range?.className
          .split(" ")
          .filter((className) => className.startsWith("cm-sem-go-"))
          .map((className) => className.slice("cm-sem-go-".length)) ?? []
      );
    });
}

describe("Go semantic tokens", () => {
  it.each([
    [["readonly"], ["cm-sem-constant", "cm-sem-go-local-constant"]],
    [["static"], ["cm-sem-global", "cm-sem-go-package-variable", "cm-sem-static"]],
    [
      ["readonly", "static"],
      ["cm-sem-constant", "cm-sem-go-package-constant", "cm-sem-static"],
    ],
    [
      ["constant", "static"],
      ["cm-sem-constant", "cm-sem-static"],
    ],
  ])("classifies variable modifiers %j", (modifiers, classes) => {
    const ranges = semanticRanges(
      doc,
      {
        tokenTypes: ["variable"],
        tokenModifiers: modifiers,
        data: [0, 0, 4, 0, (1 << modifiers.length) - 1],
      },
      false,
      "go",
    );
    expect(ranges[0]?.className.split(" ").sort()).toEqual(classes);
  });

  it("keeps local constants out of rainbow coloring and scopes readonly to Go", () => {
    const tokens = { tokenTypes: ["variable"], tokenModifiers: ["readonly"], data: [0, 0, 4, 0, 1] };
    expect(semanticRanges(doc, tokens, true, "go")[0]?.className).toBe("cm-sem-constant cm-sem-go-local-constant");
    expect(semanticRanges(doc, tokens, false, "typescript")).toEqual([]);
    expect(semanticRanges(doc, { ...tokens, data: [0, 0, 4, 0, 0] }, true, "go")[0]?.className).toContain(
      "cm-sem-rainbow-",
    );
    expect(semanticRanges(doc, { ...tokens, tokenTypes: ["parameter"] }, true, "go")[0]?.className).toContain(
      "cm-sem-rainbow-",
    );
  });

  it.each([
    ["namespace", [], "cm-sem-namespace cm-sem-go-package"],
    ["namespace", ["defaultLibrary"], "cm-sem-namespace cm-sem-builtin cm-sem-go-package"],
    ["property", [], "cm-sem-property cm-sem-go-local-field"],
    ["function", [], "cm-sem-function cm-sem-go-call"],
    ["method", [], "cm-sem-function cm-sem-go-call"],
    ["function", ["definition"], "cm-sem-function cm-sem-declaration"],
    ["type", [], "cm-sem-type cm-sem-go-type"],
    ["struct", [], "cm-sem-type cm-sem-go-type cm-sem-go-local-struct-reference"],
    ["typeParameter", [], "cm-sem-typeParameter cm-sem-go-type"],
    ["type", ["defaultLibrary"], "cm-sem-type cm-sem-builtin cm-sem-go-builtin-type-reference"],
    ["variable", [], "cm-sem-variable"],
  ])("colors %s with modifiers %j", (type, modifiers, expected) => {
    const tokens = { tokenTypes: [type], tokenModifiers: modifiers, data: [0, 0, 4, 0, modifiers.length ? 1 : 0] };
    expect(semanticRanges(doc, tokens, false, "go")[0]?.className).toBe(expected);
  });

  it.each([
    ["register(m.GetFarmData)", "GetFarmData", "method", true],
    ["m.GetFarmData()", "GetFarmData", "method", false],
    ["register(makeCallback[int])", "makeCallback", "function", true],
    ["makeCallback[int]()", "makeCallback", "function", false],
    ["(m.GetFarmData)()", "GetFarmData", "method", false],
    ["register(T.GetFarmData)", "GetFarmData", "method", true],
    ["m.GetFarmData().Validate()", "GetFarmData", "method", false],
    ["m.GetFarmData.Next()", "GetFarmData", "method", true],
    ["m.GetFarmData()", "GetFarmData", "property", false],
    ["m.GetFarmData", "GetFarmData", "property", false],
  ])("colors %s at %s according to its Go role", async (expr, name, type, asValue) => {
    const support = await loadSupport(findLanguageDescription("Go", "test.go")!);
    const line = `func run() { ${expr} }`;
    const tokens = {
      tokenTypes: [type],
      tokenModifiers: [],
      data: [0, line.indexOf(name), name.length, 0, 0],
    };
    const tree = support!.language.parser.parse(line);
    const ranges = semanticRanges(Text.of([line]), tokens, false, "go", tree);
    const classes = ranges.find(({ from }) => from === line.indexOf(name))?.className.split(" ");
    expect(classes).toContain(type === "property" ? "cm-sem-property" : "cm-sem-function");
    expect(classes?.includes("cm-sem-go-function-value")).toBe(asValue);
  });

  it("lets quoted import paths use the Go string color", async () => {
    const support = await loadSupport(findLanguageDescription("Go", "test.go")!);
    const lines = ['import "example.test/farm"', 'import farm "example.test/farm"'];
    const tokens = {
      tokenTypes: ["namespace"],
      tokenModifiers: [],
      data: [0, lines[0]!.indexOf("farm"), 4, 0, 0, 1, lines[1]!.indexOf("farm"), 4, 0, 0],
    };
    const tree = support!.language.parser.parse(lines.join("\n"));
    const ranges = semanticRanges(Text.of(lines), tokens, false, "go", tree);
    expect(ranges).toHaveLength(1);
    expect(ranges[0]?.from).toBe(lines[0]!.length + 1 + lines[1]!.indexOf("farm"));
  });

  it("colors a method receiver without coloring a nested parameter with the same name", async () => {
    const support = await loadSupport(findLanguageDescription("Go", "test.go")!);
    const lines = ["func (r *T) Run(value int) {", "    r.Set(value)", "    func(r *T) { r.Set(value) }(r)", "}"];
    const data = [
      0,
      lines[0]!.indexOf("r "),
      1,
      0,
      1,
      1,
      lines[1]!.indexOf("r."),
      1,
      0,
      0,
      2,
      lines[2]!.indexOf("r "),
      1,
      0,
      1,
      2,
      lines[2]!.indexOf("r."),
      1,
      0,
      0,
      2,
      lines[2]!.lastIndexOf("r"),
      1,
      0,
      0,
    ];
    const tree = support!.language.parser.parse(lines.join("\n"));
    const ranges = semanticRanges(
      Text.of(lines),
      { tokenTypes: ["parameter"], tokenModifiers: ["definition"], data },
      false,
      "go",
      tree,
    );
    expect(
      ranges
        .filter(({ source }) => !source)
        .filter(({ className }) => className.includes("cm-sem-parameter"))
        .map((range) => range.className.includes("cm-sem-go-receiver")),
    ).toEqual([true, true, false, false, true]);
  });

  it("colors receiver references in signatures before same-named nested parameters come into scope", async () => {
    expect(
      await goRoles(
        'import "unsafe"; type T struct{ a byte }; func (recv T) f() { _ = func(recv [unsafe.Sizeof(recv)]int) { _ = recv }; var _ func(recv [unsafe.Sizeof(recv)]int); type _ interface{ M(recv int) } }',
        [
          ["recv", "parameter", ["definition", "struct"]],
          ["recv", "parameter", ["definition", "array", "shadowing"]],
          ["recv", "parameter", ["struct"]],
          ["recv", "parameter", ["array"]],
          ["recv", "parameter", ["definition", "array"]],
          ["recv", "parameter", ["struct"]],
          ["recv", "parameter", ["definition", "number"]],
        ],
      ),
    ).toEqual([["receiver"], [], ["receiver"], [], [], ["receiver"], []]);
  });

  it("gives GoLand color attributes to shadowing, type declarations and labels", () => {
    const cases = [
      ["variable", "shadowing", "shadowing"],
      ["struct", "declaration", "type-declaration"],
      ["label", undefined, "label"],
    ] as const;
    for (const [type, modifier, role] of cases) {
      const tokens = {
        tokenTypes: [type],
        tokenModifiers: modifier ? [modifier] : [],
        data: [0, 0, 4, 0, modifier ? 1 : 0],
      };
      expect(semanticRanges(doc, tokens, false, "go")[0]?.className).toContain(`cm-sem-go-${role}`);
    }
  });

  it.each([
    ["type Exported struct{}", "Exported", "type", ["definition", "struct"], "exported-struct"],
    ["var value local", "local", "type", ["interface"], "local-interface-reference"],
    ["const (Max = 10)", "Max", "variable", ["definition", "readonly"], "exported-constant"],
    ["func f() { if i := 0; i > 2 {} }", "i :=", "variable", ["definition"], "scope-variable"],
    ["func f(v any) { switch x := v.(type) {} }", "x :=", "variable", ["definition"], "scope-variable"],
    ["func f() { i := 1; i, j := 2, 3 }", "i, j", "variable", [], "short-reassignment"],
    ["func f() { Callback() }", "Callback", "variable", ["static", "signature"], "exported-variable-call"],
    ["func f() { s.callback() }", "callback", "property", ["signature"], "field-call"],
  ])("classifies the GoLand color role in %s", async (line, marker, type, modifiers, role) => {
    const support = await loadSupport(findLanguageDescription("Go", "test.go")!);
    const from = line.indexOf(marker);
    const length = marker.match(/^\w+/)![0].length;
    const ranges = semanticRanges(
      Text.of([line]),
      { tokenTypes: [type], tokenModifiers: modifiers, data: [0, from, length, 0, (1 << modifiers.length) - 1] },
      false,
      "go",
      support!.language.parser.parse(line),
    );
    expect(ranges.find((range) => range.from === from)?.className).toContain(`cm-sem-go-${role}`);
  });

  it("uses independent settings for package-local variables, fields and builtins", async () => {
    expect(
      await goRoles("var global int; type T struct { field int }; func f() { println(global) }", [
        ["global", "variable", ["definition", "static"]],
        ["int", "type", ["defaultLibrary"]],
        ["field", "property", ["definition"]],
        ["println", "function", ["defaultLibrary"]],
        ["global", "variable", ["static"]],
      ]),
    ).toEqual([
      ["package-variable"],
      ["builtin-type-reference"],
      ["local-field"],
      ["builtin-function-call"],
      ["package-variable"],
    ]);
  });

  it("keeps calling a parameter in the parameter role", async () => {
    expect(
      await goRoles("func f(cb func()) { cb() }", [
        ["cb", "parameter", ["definition"]],
        ["cb", "parameter"],
      ]),
    ).toEqual([[], []]);
  });

  it("uses the short reassignment role when the existing binding is a parameter or receiver", async () => {
    expect(
      await goRoles("func (recv T) f(arg int) { recv, arg, extra := recv, 1, 2; _, _, _ = recv, arg, extra }", [
        ["recv", "parameter", ["definition"]],
        ["arg", "parameter", ["definition"]],
        ["recv", "parameter"],
        ["arg", "parameter"],
        ["recv", "parameter"],
      ]),
    ).toEqual([["receiver"], [], ["short-reassignment"], ["short-reassignment"], ["receiver"]]);
  });

  it("keeps indexed values in their variable and field roles", async () => {
    expect(
      await goRoles("func f() { callbacks[0](); callbacks[i](); object.handlers[i]() }", [
        ["callbacks", "variable"],
        ["callbacks", "variable"],
        ["handlers", "property"],
      ]),
    ).toEqual([[], [], ["local-field"]]);
  });

  it("uses the type specification color for references to same-file named types", async () => {
    expect(
      await goRoles(
        'import "net/http"; type Base struct{}; type Client Base; type Alias = Base; func f(){ type Client struct{}; var _ Client }; var _ Client; var _ Alias; var _ http.Client',
        [
          ["Base", "type", ["definition", "struct"]],
          ["Client", "type", ["definition", "struct"]],
          ["Alias", "type", ["definition", "struct"]],
          ["Client", "type", ["definition", "struct", "shadowing"]],
          ["Client", "type", ["struct"]],
          ["Client", "type", ["struct"]],
          ["Alias", "type", ["struct"]],
          ["Client", "type", ["struct"]],
        ],
      ),
    ).toEqual([
      ["type", "type-declaration", "exported-struct"],
      ["type", "type-declaration"],
      ["type", "type-declaration"],
      ["type", "type-declaration", "exported-struct"],
      ["type", "exported-struct-reference"],
      ["type"],
      ["type"],
      ["type", "exported-struct-reference"],
    ]);
  });

  it("colors scope declarations and references through the end of their lexical scope", async () => {
    expect(
      await goRoles(
        "func f() { if scoped := 1; scoped > 0 { var fresh = scoped; _ = fresh }; scoped := 2; _ = scoped }",
        [
          ["scoped", "variable", ["definition"]],
          ["scoped", "variable"],
          ["fresh", "variable", ["definition"]],
          ["scoped", "variable"],
          ["fresh", "variable"],
          ["scoped", "variable", ["definition"]],
          ["scoped", "variable"],
        ],
      ),
    ).toEqual([
      ["scope-variable"],
      ["scope-variable"],
      ["scope-variable"],
      ["scope-variable"],
      ["scope-variable"],
      [],
      [],
    ]);
  });

  it("keeps the range and type switch bindings scoped and a select-only binding local", async () => {
    expect(
      await goRoles(
        "func f(input any, ch chan int) { for idx := range 3 { _ = idx }; switch item := input.(type) { case string: _ = item; default: _ = item }; select { case value := <-ch: _ = value; default: } }",
        [
          ["idx", "variable", ["definition"]],
          ["idx", "variable"],
          ["item", "variable", ["definition"]],
          ["item", "variable"],
          ["item", "variable"],
          ["value", "variable", ["definition"]],
          ["value", "variable"],
        ],
      ),
    ).toEqual([
      ["scope-variable"],
      ["scope-variable"],
      ["scope-variable"],
      ["scope-variable"],
      ["scope-variable"],
      [],
      [],
    ]);
  });

  it("carries the gopls shadowing bit to uses of the correct binding", async () => {
    expect(
      await goRoles(
        "func f() { value := 1; { value := value + 1; _ = value; { value, fresh := value, 2; _ = value } }; _ = value }",
        [
          ["value", "variable", ["definition"]],
          ["value", "variable", ["definition", "shadowing"]],
          ["value", "variable"],
          ["value", "variable"],
          ["value", "variable", ["definition", "shadowing"]],
          ["value", "variable"],
          ["value", "variable"],
          ["value", "variable"],
        ],
      ),
    ).toEqual([[], ["shadowing"], [], ["shadowing"], ["shadowing"], ["shadowing"], ["shadowing"], []]);
  });

  it("excludes imports from variable shadowing while preserving shadowing of locals", async () => {
    expect(
      await goRoles(
        'import (pkgAlias "fmt"; "math/rand/v2"); func f() { pkgAlias.Println(rand.Int()); pkgAlias := 1; _ = pkgAlias; { pkgAlias := 2; _ = pkgAlias }; if rand := 1; rand > 0 {} }; func g(pkgAlias int) { { pkgAlias := 3; _ = pkgAlias } }',
        [
          ["pkgAlias", "namespace"],
          ["rand", "namespace"],
          ["pkgAlias", "namespace"],
          ["rand", "namespace"],
          ["pkgAlias", "variable", ["definition", "number", "shadowing"]],
          ["pkgAlias", "variable", ["number"]],
          ["pkgAlias", "variable", ["definition", "number", "shadowing"]],
          ["pkgAlias", "variable", ["number"]],
          ["rand", "variable", ["definition", "number", "shadowing"]],
          ["rand", "variable", ["number"]],
          ["pkgAlias", "parameter", ["definition", "number", "shadowing"]],
          ["pkgAlias", "variable", ["definition", "number", "shadowing"]],
          ["pkgAlias", "variable", ["number"]],
        ],
      ),
    ).toEqual([
      ["package"],
      [],
      ["package"],
      ["package"],
      [],
      [],
      ["shadowing"],
      ["shadowing"],
      ["scope-variable"],
      ["scope-variable"],
      [],
      ["shadowing"],
      ["shadowing"],
    ]);
  });

  it("does not guess an implicit package name from the last import path component", async () => {
    expect(
      await goRoles(
        'import "example.test/other"; func f() { packageName.Run(); other := 0; { other := 1; _ = other }; _ = other }',
        [
          ["packageName", "namespace"],
          ["other", "variable", ["definition", "number"]],
          ["other", "variable", ["definition", "number", "shadowing"]],
          ["other", "variable", ["number"]],
          ["other", "variable", ["number"]],
        ],
      ),
    ).toEqual([["package"], [], ["shadowing"], ["shadowing"], []]);
  });

  it("distinguishes bare package constant references from shadowing local constants", async () => {
    const support = await loadSupport(findLanguageDescription("Go", "test.go")!);
    const lines = [
      "package demo",
      "const Max = 3",
      "func f() {",
      "    const Max = Max + 1",
      "    _ = Max",
      "}",
      "var n = Max",
      "func g() {",
      "    switch {",
      "    case true:",
      "        const Max = 1",
      "        _ = Max",
      "    default:",
      "        _ = Max",
      "    }",
      "}",
    ];
    const doc = Text.of(lines);
    const tokens = {
      tokenTypes: ["variable"],
      tokenModifiers: ["readonly"],
      data: [3, 4, 6, 11, 13].flatMap((row) => [row, lines[row]!.lastIndexOf("Max"), 3, 0, 1]),
    };
    const ranges = semanticRanges(doc, tokens, false, "go", support!.language.parser.parse(doc.toString()));
    const constants = ranges.filter(({ className }) => className.includes("cm-sem-constant"));
    expect(constants.map(({ className }) => className.includes("cm-sem-go-exported-constant"))).toEqual([
      true,
      false,
      true,
      false,
      true,
    ]);
  });

  it("colors build constraints, struct tags, escapes and Go punctuation independently", async () => {
    const support = await loadSupport(findLanguageDescription("Go", "test.go")!);
    const lines = [
      "//go:build (linux || windows)",
      "package example",
      "// See [T].",
      "/* block */",
      'type T struct { Field *string `json:"name" other` }',
      'func f() { fmt.Println("\\n\\z", T{}); }',
    ];
    const text = lines.join("\n");
    const tree = support!.language.parser.parse(text);
    const ranges = semanticRanges(Text.of(lines), { tokenTypes: [], tokenModifiers: [], data: [] }, false, "go", tree);
    const classified = ranges.map(({ from, to, className }) => [text.slice(from, to), className]);
    expect(classified).toEqual(
      expect.arrayContaining([
        ["linux", "cm-sem-go-build-tag"],
        ["||", "cm-sem-go-build-operator"],
        ["(", "cm-sem-go-build-parentheses"],
        ["T", "cm-sem-go-comment-reference"],
        ["/* block */", "cm-sem-go-block-comment"],
        ["json", "cm-sem-go-tag-key"],
        [":", "cm-sem-go-tag-colon"],
        ['"name"', "cm-sem-go-tag-value"],
        [" other", "cm-sem-go-tag-text"],
        ["\\n", "cm-sem-go-valid-escape"],
        ["\\z", "cm-sem-go-invalid-escape"],
        [".", "cm-sem-go-dot"],
        [",", "cm-sem-go-comma"],
        [";", "cm-sem-go-semicolon"],
        ["*", "cm-sem-go-operator"],
      ]),
    );
  });

  it("leaves missing server tokens to syntax highlighting", () => {
    expect(semanticRanges(doc, { tokenTypes: [], tokenModifiers: [], data: [] }, true, "go")).toEqual([]);
  });

  it("uses the matching constant color for declarations while the server is unavailable", async () => {
    const support = await loadSupport(findLanguageDescription("Go", "test.go")!);
    const doc = Text.of(["const Exported = 1", "const internal = 2", "func f() { const local = 3 }"]);
    const tokens = { tokenTypes: [], tokenModifiers: [], data: [] };
    const ranges = semanticRanges(doc, tokens, false, "go", support!.language.parser.parse(doc.toString()));
    expect(
      ranges
        .filter(({ source, className }) => source === "fallback" && className.endsWith("-constant"))
        .map(({ className }) => className),
    ).toEqual(["cm-sem-go-exported-constant", "cm-sem-go-package-constant", "cm-sem-go-local-constant"]);
  });

  it("marks a plain identifier as fallback syntax only while it is outside a call", async () => {
    const support = await loadSupport(findLanguageDescription("Go", "test.go")!);
    const tokens = { tokenTypes: [], tokenModifiers: [], data: [] };
    for (const [expr, fallback] of [
      ["target", true],
      ["target()", false],
    ] as const) {
      const line = `func f() { ${expr} }`;
      const ranges = semanticRanges(Text.of([line]), tokens, false, "go", support!.language.parser.parse(line));
      expect(
        ranges.some(({ className, source }) => className === "cm-sem-go-plain-identifier" && source === "fallback"),
      ).toBe(fallback);
    }
  });
});
