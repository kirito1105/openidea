import { expect, test } from "@playwright/test";

test("gopls constants and globals use the Go scheme attributes", async ({ page }) => {
  await page.goto("/e2e/goHighlight.html");
  const constant = page.locator(".cm-sem-constant").filter({ hasText: /^LocalLimit$/ });
  await expect(constant).toHaveText("LocalLimit");
  await expect(constant).toHaveCSS("color", "rgb(34, 68, 102)");
  const packageLocal = page.locator(".cm-sem-go-package-variable");
  await expect(packageLocal).toHaveText("internal");
  await expect(packageLocal).toHaveCSS("color", "rgb(51, 85, 119)");
  const exported = page.locator(".cm-sem-go-exported-variable");
  await expect(exported).toHaveText("Global");
  await expect(exported).toHaveCSS("color", "rgb(188, 190, 196)");
  await expect(page.locator(".cm-sem-namespace").filter({ hasText: /^fmt$/ })).toHaveText("fmt");
});

test("a qualified Go constant uses the exported constant style in a switch case", async ({ page }) => {
  await page.goto("/e2e/goHighlight.html");
  await expect(page.locator(".cm-sem-namespace").filter({ hasText: /^cmdmsg$/ })).toHaveCSS(
    "color",
    "rgb(175, 191, 126)",
  );
  const exported = page.locator(".cm-sem-go-exported-constant").filter({ hasText: /^ModType_Space$/ });
  await expect(exported).toHaveCSS("color", "rgb(199, 125, 187)");
  await expect(exported).toHaveCSS("font-style", "italic");
});

test("Go methods and functions use the colors of their call or value role", async ({ page }) => {
  await page.goto("/e2e/goHighlight.html");
  const methods = page.locator(".cm-sem-function").filter({ hasText: /^GetFarmData$/ });
  await expect(methods).toHaveCount(2);
  await expect(methods.nth(0)).toHaveCSS("color", "rgb(86, 168, 245)");
  await expect(methods.nth(1)).toHaveCSS("color", "rgb(176, 157, 121)");
  await expect(page.locator(".cm-sem-namespace").filter({ hasText: /^farm$/ })).toHaveCSS(
    "color",
    "rgb(175, 191, 126)",
  );
  await expect(page.locator(".cm-sem-function").filter({ hasText: /^RegisterGetFarmDataCaller$/ })).toHaveCSS(
    "color",
    "rgb(176, 157, 121)",
  );
  await expect(page.locator(".cm-sem-property")).toHaveCSS("color", "rgb(188, 190, 196)");
  await expect(page.locator(".cm-sem-type").filter({ hasText: "Manager" })).toHaveCSS("color", "rgb(111, 175, 189)");
  await expect(page.locator(".cm-sem-type").filter({ hasText: "uint32" })).toHaveCSS("color", "rgb(204, 120, 50)");
  for (const name of ["true", "println"]) {
    await expect(page.locator(".cm-sem-builtin").filter({ hasText: new RegExp(`^${name}$`) })).toHaveCSS(
      "color",
      "rgb(204, 120, 50)",
    );
  }
});

test("Go punctuation and struct tag fields can be colored independently", async ({ page }) => {
  await page.goto("/e2e/goHighlight.html");
  await expect(page.locator(".cm-sem-go-dot").first()).toHaveCSS("color", "rgb(34, 119, 51)");
  await expect(page.locator(".cm-sem-go-operator").first()).toHaveCSS("color", "rgb(17, 34, 51)");
  await expect(page.locator(".cm-sem-go-comma").first()).toHaveCSS("color", "rgb(188, 190, 196)");
  await expect(page.locator(".cm-sem-go-comma").first()).toHaveCSS("font-weight", "400");
  await expect(page.locator(".cm-sem-go-parentheses").first()).toHaveCSS("color", "rgb(136, 51, 153)");
  await expect(page.locator(".cm-sem-go-tag-key")).toHaveText("json");
  await expect(page.locator(".cm-sem-go-tag-key")).toHaveCSS("color", "rgb(153, 102, 34)");
  await expect(page.locator(".cm-sem-go-tag-value")).toHaveCSS("color", "rgb(34, 102, 153)");
});

test("an imported GoLand scheme colors Go tokens in the editor", async ({ page }) => {
  await page.goto("/e2e/goHighlight.html?import-goland");
  const pkg = page.locator(".cm-sem-namespace").filter({ hasText: /^farm$/ });
  await expect(pkg).toHaveCSS("color", "rgb(34, 170, 68)");
  const receivers = page.locator(".cm-sem-go-receiver");
  await expect(receivers).toHaveCount(2);
  await expect(receivers.first()).toHaveCSS("color", "rgb(78, 173, 229)");
  await expect(receivers.last()).toHaveCSS("color", "rgb(78, 173, 229)");
  const methods = page.locator(".cm-sem-function").filter({ hasText: /^GetFarmData$/ });
  await expect(methods.first()).toHaveCSS("color", "rgb(86, 168, 245)");
  await expect(methods.last()).toHaveCSS("color", "rgb(170, 187, 204)");
  await expect(methods.last()).toHaveCSS("font-weight", "700");
  await expect(page.locator(".cm-sem-function").filter({ hasText: /^localCall$/ })).toHaveCSS(
    "color",
    "rgb(176, 157, 121)",
  );
  await expect(page.locator(".cm-sem-property")).toHaveCSS("color", "rgb(188, 190, 196)");
});
