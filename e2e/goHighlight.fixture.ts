import "../src/styles/tokens.css";
import { EditorView } from "@codemirror/view";
import { syntaxHighlighting } from "@codemirror/language";
import { commands } from "../src/platform/ipc";
import { setInvokeRoute } from "../src/platform/tauriCore";
import { schemeCss } from "../src/platform/colorScheme";
import { openideaHighlightStyle } from "../src/editor/core/cm/highlight";
import { findLanguageDescription, loadSupport } from "../src/editor/core/cm/languages";
import { lspDoc } from "../src/editor/lsp/lsp";
import { semanticExtension } from "../src/editor/lsp/semantic";
import { lspTheme } from "../src/editor/lsp/theme";

const lines = [
  "const Limit = 3",
  "var Global = 1",
  "fmt.Println(Global)",
  "func Greet() {}",
  "func Use(m Manager, id uint32) {",
  "  farm.RegisterGetFarmDataCaller(RoomDBMgr_GetMe().GetFarmData)",
  "  RoomDBMgr_GetMe().GetFarmData()",
  "  fmt.Println(m.farm, id)",
  "  if true { println(id) }",
  "}",
];
const types = ["variable", "namespace", "function", "method", "property", "type"];
const token = (row: number, name: string, type: string, modifiers = 0, start = 0) => [
  row,
  lines[row]!.indexOf(name, start),
  name.length,
  types.indexOf(type),
  modifiers,
];

setInvokeRoute(() => null);
commands.lspSemanticTokens = async () => ({
  status: "ok",
  data: {
    tokenTypes: types,
    tokenModifiers: ["readonly", "static", "declaration", "deprecated", "defaultLibrary"],
    data: [
      ...token(0, "Limit", "variable", 5),
      ...token(1, "Global", "variable", 6),
      ...token(2, "fmt", "namespace"),
      ...token(3, "Greet", "function", 14),
      ...token(4, "Manager", "type"),
      ...token(4, "uint32", "type", 16),
      ...token(5, "farm", "namespace"),
      ...token(5, "RegisterGetFarmDataCaller", "function"),
      ...token(5, "RoomDBMgr_GetMe", "function"),
      ...token(5, "GetFarmData", "method", 0, lines[5]!.indexOf("RoomDBMgr_GetMe")),
      ...token(6, "RoomDBMgr_GetMe", "function"),
      ...token(6, "GetFarmData", "method"),
      ...token(7, "Println", "function"),
      ...token(7, "farm", "property"),
      ...token(8, "true", "variable", 17),
      ...token(8, "println", "function", 16),
    ],
  },
});
const style = document.createElement("style");
style.textContent = schemeCss("dark", {
  dark: {
    "go.constant": { foreground: "#224466" },
    "go.globalVariable": { foreground: "#335577" },
    "go.packageReference": { foreground: "#AFBF7E" },
    "go.functionCall": { foreground: "#B09D79" },
    "go.field": { foreground: "#BCBEC4" },
    "go.className": { foreground: "#6FAFBD" },
    "go.predefinedType": { foreground: "#CC7832" },
    "go.predefined": { foreground: "#CC7832" },
    "go.literalKeyword": { foreground: "#CC7832" },
  },
});
document.head.append(style);
const host = document.createElement("section");
host.dataset.language = "Go";
document.body.append(host);
const support = await loadSupport(findLanguageDescription("Go", "demo.go")!);
new EditorView({
  parent: host,
  doc: lines.join("\n"),
  extensions: [
    support!,
    syntaxHighlighting(openideaHighlightStyle),
    lspTheme,
    lspDoc.of({ doc: 1, path: "demo.go", language: "go", uiMode: "Go", readOnly: false }),
    semanticExtension(),
  ],
});
