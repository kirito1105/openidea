import { describe, expect, it } from "vitest";
import { Text } from "@codemirror/state";
import { findLanguageDescription, loadSupport } from "@/editor/core/cm/languages";
import { semanticRanges } from "../index";

const doc = Text.of(["name"]);
describe("Go semantic tokens", () => {
  it.each([
    [["readonly"], ["cm-sem-constant"]],
    [["static"], ["cm-sem-global", "cm-sem-static"]],
    [
      ["readonly", "static"],
      ["cm-sem-constant", "cm-sem-static"],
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
    expect(semanticRanges(doc, tokens, true, "go")[0]?.className).toBe("cm-sem-constant");
    expect(semanticRanges(doc, tokens, false, "typescript")).toEqual([]);
    expect(semanticRanges(doc, { ...tokens, data: [0, 0, 4, 0, 0] }, true, "go")[0]?.className).toContain(
      "cm-sem-rainbow-",
    );
    expect(semanticRanges(doc, { ...tokens, tokenTypes: ["parameter"] }, true, "go")[0]?.className).toContain(
      "cm-sem-rainbow-",
    );
  });

  it("retains package, field and function roles from the common decoder", () => {
    for (const [type, expected] of [
      ["namespace", "cm-sem-namespace"],
      ["property", "cm-sem-property"],
      ["function", "cm-sem-function"],
      ["type", "cm-sem-type"],
      ["typeParameter", "cm-sem-typeParameter"],
    ]) {
      expect(
        semanticRanges(doc, { tokenTypes: [type!], tokenModifiers: [], data: [0, 0, 4, 0, 0] }, false, "go")[0]
          ?.className,
      ).toBe(expected);
    }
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
    const classes = ranges[0]?.className.split(" ");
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
    expect(ranges.map((range) => range.className.includes("cm-sem-go-receiver"))).toEqual([
      true,
      true,
      false,
      false,
      true,
    ]);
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

  it("leaves missing server tokens to syntax highlighting", () => {
    expect(semanticRanges(doc, { tokenTypes: [], tokenModifiers: [], data: [] }, true, "go")).toEqual([]);
  });
});
