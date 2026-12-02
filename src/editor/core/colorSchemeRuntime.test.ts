import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { ActiveTheme, Settings } from "@/bindings";
import { usePlugins } from "@/features/plugins/store";
import { _setSchemeSource } from "@/platform/colorScheme";
import { useProject } from "@/platform/project";
import { installColorScheme } from "./colorSchemeRuntime";

it("inherits a Go effect from the followed plugin when only its color is overridden", async () => {
  const root = document.documentElement;
  const previousSettings = useProject.getState().settings;
  const previousTheme = usePlugins.getState().activeTheme;
  const plugin: ActiveTheme = {
    pluginId: "test-theme",
    theme: {
      id: "night",
      name: "Night",
      kind: "dark",
      tokens: { "--syn-doc-comment-tag-effect": "underline #123456" },
    },
  };
  const selectScheme = (colorScheme: string) =>
    useProject.setState({
      settings: {
        editor: { colorScheme, colorOverrides: { dark: { "go.docCommentTag": { effectColor: "#abcdef" } } } },
      } as Settings,
    });
  _setSchemeSource(readFileSync("src/styles/tokens.css", "utf8"));
  root.dataset.theme = "dark";
  root.dataset.pluginTheme = "test-theme/night";
  usePlugins.setState({ activeTheme: plugin });
  selectScheme("theme-default");
  const dispose = installColorScheme();
  const effect = () => document.getElementById("openidea-editor-color-scheme")!.textContent;
  try {
    expect(effect()).toContain("--syn-doc-comment-tag-effect: underline #abcdef !important");
    usePlugins.setState({
      activeTheme: {
        ...plugin,
        theme: { ...plugin.theme, tokens: { "--syn-doc-comment-tag-effect": "line-through" } },
      },
    });
    expect(effect()).toContain("--syn-doc-comment-tag-effect: line-through #abcdef !important");
    selectScheme("dark");
    expect(effect()).toContain("--syn-doc-comment-tag-effect: none !important");
    selectScheme("theme-default");
    delete root.dataset.pluginTheme;
    await Promise.resolve();
    expect(effect()).toContain("--syn-doc-comment-tag-effect: none !important");
  } finally {
    dispose();
    delete root.dataset.theme;
    delete root.dataset.pluginTheme;
    usePlugins.setState({ activeTheme: previousTheme });
    useProject.setState({ settings: previousSettings });
    _setSchemeSource("");
  }
});
