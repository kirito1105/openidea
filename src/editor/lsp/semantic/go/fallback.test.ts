import { Text } from "@codemirror/state";
import { expect, it } from "vitest";
import { findLanguageDescription, loadSupport } from "@/editor/core/cm/languages";
import { semanticRanges } from "../index";

it("uses Go declaration colors before gopls returns its semantic tokens", async () => {
  const source = [
    "package example",
    'import dep "example.com/dep"',
    "var Exported, internal = 1, 2",
    "type Similar = Entry",
    "type Entry struct { ExportedField, field int }",
    "type runner interface { execute(input dep.Item) }",
    "func (receiver Entry) Run(value int) { var local = value; _ = local }",
  ].join("\n");
  const support = await loadSupport(findLanguageDescription("Go", "demo.go")!);
  const tree = support!.language.parser.parse(source);
  const nodes = semanticRanges(
    Text.of(source.split("\n")),
    { tokenTypes: [], tokenModifiers: [], data: [] },
    false,
    "go",
    tree,
  )
    .filter(({ source }) => source === "fallback")
    .map(({ from, to, className }) => [source.slice(from, to), className]);
  expect(nodes).toEqual(
    expect.arrayContaining([
      ["dep", "cm-sem-namespace cm-sem-go-package"],
      ["Similar", "cm-sem-go-type-declaration"],
      ["Entry", "cm-sem-go-exported-struct"],
      ["runner", "cm-sem-go-local-interface"],
      ["Exported", "cm-sem-go-exported-variable"],
      ["internal", "cm-sem-go-package-variable"],
      ["Run", "cm-sem-go-exported-function"],
      ["receiver", "cm-sem-parameter cm-sem-go-receiver"],
      ["value", "cm-sem-parameter"],
      ["field", "cm-sem-go-local-field"],
      ["ExportedField", "cm-sem-go-exported-field"],
      ["local", "cm-sem-variable"],
    ]),
  );
  expect(nodes.filter(([name, role]) => name === "dep" && role === "cm-sem-namespace cm-sem-go-package")).toHaveLength(
    2,
  );
});

it("uses Go package, type and call overrides before gopls returns", async () => {
  const source = 'package pkg\nimport cfg "example/config"\nfunc f(x Config, y cfg.Item) { x.Show(); run() }';
  const support = await loadSupport(findLanguageDescription("Go", "demo.go")!);
  const tree = support!.language.parser.parse(source);
  const ranges = semanticRanges(
    Text.of(source.split("\n")),
    { tokenTypes: [], tokenModifiers: [], data: [] },
    false,
    "go",
    tree,
  );
  const tokens = ranges.map(({ from, to, className }) => [source.slice(from, to), className]);
  expect(tokens).toEqual(
    expect.arrayContaining([
      ["pkg", "cm-sem-namespace cm-sem-go-package"],
      ["cfg", "cm-sem-namespace cm-sem-go-package"],
      ["Config", "cm-sem-type cm-sem-go-type"],
      ["Item", "cm-sem-type cm-sem-go-type"],
      ["Show", "cm-sem-function cm-sem-go-call"],
      ["run", "cm-sem-function cm-sem-go-call"],
    ]),
  );
});

it("lets gopls identify an ordinary function named new in ambiguous call syntax", async () => {
  const source = "var _ = new(list[i])";
  const support = await loadSupport(findLanguageDescription("Go", "demo.go")!);
  const tree = support!.language.parser.parse(source);
  const ranges = semanticRanges(
    Text.of([source]),
    {
      tokenTypes: ["function"],
      tokenModifiers: ["signature"],
      data: [0, 8, 3, 0, 1],
    },
    false,
    "go",
    tree,
  );
  expect(ranges.find(({ from, to }) => from === 8 && to === 11)).toMatchObject({
    className: "cm-sem-function cm-sem-go-call",
  });
});

it("uses the builtin call color without gopls only where the argument is a literal type", async () => {
  const source = "package p\nfunc f() { make([]int, 2); new([]int); new(list[i]); pkg.make(2); pkg.new(2) }";
  const support = await loadSupport(findLanguageDescription("Go", "demo.go")!);
  const tree = support!.language.parser.parse(source);
  const ranges = semanticRanges(
    Text.of(source.split("\n")),
    { tokenTypes: [], tokenModifiers: [], data: [] },
    false,
    "go",
    tree,
  );
  expect(
    ranges
      .filter(({ className }) => className === "cm-sem-go-builtin-function-call")
      .map(({ from, to }) => source.slice(from, to)),
  ).toEqual(["make", "new"]);
});
