import { expect, test } from "@playwright/test";

test("gopls constants and globals use the Go scheme attributes", async ({ page }) => {
  await page.goto("/e2e/goHighlight.html");
  const constant = page.locator(".cm-sem-constant").filter({ hasText: /^Limit$/ });
  await expect(constant).toHaveText("Limit");
  await expect(constant).toHaveCSS("color", "rgb(34, 68, 102)");
  await expect(page.locator(".cm-sem-global")).toHaveText("Global");
  await expect(page.locator(".cm-sem-global")).toHaveCSS("color", "rgb(51, 85, 119)");
  await expect(page.locator(".cm-sem-namespace").filter({ hasText: /^fmt$/ })).toHaveText("fmt");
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
