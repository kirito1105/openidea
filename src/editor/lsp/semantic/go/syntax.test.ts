import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { findLanguageDescription, loadSupport } from "@/editor/core/cm/languages";
import { goSyntaxRanges } from "./syntax";

async function highlights(source: string, tokens: readonly string[]) {
  const support = await loadSupport(findLanguageDescription("Go", "test.go")!);
  const tree = support!.language.parser.parse(source);
  return goSyntaxRanges(tree, Text.of(source.split("\n"))).flatMap(({ from, to, className }) => {
    const token = className.slice("cm-sem-go-".length);
    return tokens.includes(token) ? [[source.slice(from, to), token]] : [];
  });
}

describe("Go syntax colors", () => {
  it("uses the dot color for variadic parameters and spread arguments", async () => {
    const source = "package p\nfunc f(v ...int) { pkg.F(v...) }";
    expect(await highlights(source, ["dot", "operator"])).toEqual([
      ["...", "dot"],
      [".", "dot"],
      ["...", "dot"],
    ]);
  });

  it("uses the package color for the dot import and the dot color in an expression", async () => {
    const source = 'package p\nimport . "math"\nvar _ = p.Value';
    const support = await loadSupport(findLanguageDescription("Go", "test.go")!);
    const ranges = goSyntaxRanges(support!.language.parser.parse(source), Text.of(source.split("\n")));
    expect(ranges.filter(({ from, to }) => source.slice(from, to) === ".").map(({ className }) => className)).toEqual([
      "cm-sem-namespace cm-sem-go-package",
      "cm-sem-go-dot",
    ]);
  });

  it("leaves type-set tildes in the default text style", async () => {
    expect(await highlights("package p\ntype Number interface { ~int | ~float64 }", ["operator"])).toEqual([
      ["|", "operator"],
    ]);
  });

  it("highlights known directives as complete words", async () => {
    const source = [
      "//line example.go:5",
      "//export Example",
      "//go:embed fixture",
      "//go:build-not-a-directive linux",
      "// +build-other linux",
      "//go:unknown name",
      "package p",
    ].join("\n");
    expect(await highlights(source, ["comment-keyword", "build-tag"])).toEqual([
      ["line", "comment-keyword"],
      ["export", "comment-keyword"],
      ["go:embed", "comment-keyword"],
    ]);
  });

  it("uses the operators of the corresponding build constraint syntax", async () => {
    const source = "//go:build linux,amd64 && (!darwin || windows)\n// +build (linux,amd64 || !darwin)\npackage p";
    expect(await highlights(source, ["build-parentheses", "build-operator"])).toEqual([
      ["&&", "build-operator"],
      ["(", "build-parentheses"],
      ["!", "build-operator"],
      ["||", "build-operator"],
      [")", "build-parentheses"],
      [",", "build-operator"],
      ["!", "build-operator"],
    ]);
  });

  it("colors GoDoc pointer references without treating adjacent prose and Markdown as references", async () => {
    const source = "// See [*T.M], [T], map[T]Value, Prefix[T], [Link](url), [Label][URL], and [T.].\npackage p";
    expect(await highlights(source, ["comment-reference"])).toEqual([
      ["T.M", "comment-reference"],
      ["T", "comment-reference"],
    ]);
  });

  it("colors only an initial sequence of well-formed struct tag pairs", async () => {
    const source = 'package p\ntype T struct { Field string `xml:"name" arbitrary json:"other"` }';
    expect(await highlights(source, ["tag-key", "tag-colon", "tag-value", "tag-text"])).toEqual([
      ["xml", "tag-key"],
      [":", "tag-colon"],
      ['"name"', "tag-value"],
      [' arbitrary json:"other"', "tag-text"],
    ]);
  });

  it("colors complete invalid numeric escapes and preserves valid escapes next to them", async () => {
    const source = String.raw`package p
var _ = "\377\400\uD800\U00110000\u1234\xG1\u12\n\U0001F600"`;
    expect(await highlights(source, ["valid-escape", "invalid-escape"])).toEqual([
      ["\\377", "valid-escape"],
      ["\\400", "invalid-escape"],
      ["\\uD800", "invalid-escape"],
      ["\\U00110000", "invalid-escape"],
      ["\\u1234", "valid-escape"],
      ["\\xG1", "invalid-escape"],
      ["\\u12", "invalid-escape"],
      ["\\n", "valid-escape"],
      ["\\U0001F600", "valid-escape"],
    ]);
  });

  it("recognizes an escaped quote while the string is still open", async () => {
    const source = String.raw`package p
var _ = "unfinished\"`;
    expect(await highlights(source, ["valid-escape", "invalid-escape"])).toEqual([['\\"', "valid-escape"]]);
  });

  it("uses the string text color for rune escapes", async () => {
    const source = String.raw`package p
var r = '\n'
var s = "\n"`;
    expect(await highlights(source, ["valid-escape", "invalid-escape"])).toEqual([["\\n", "valid-escape"]]);
  });

  it("colors illegal source characters without coloring punctuation inside literals or comments", async () => {
    const source = 'package p\nvar _ = @\nvar _ = a § b\nvar _ = 😊\nvar _ = "😊§@"\n// 😊§@\nvar λ = 1';
    expect(await highlights(source, ["bad-character"])).toEqual([
      ["@", "bad-character"],
      ["§", "bad-character"],
      ["😊", "bad-character"],
    ]);
  });
});
