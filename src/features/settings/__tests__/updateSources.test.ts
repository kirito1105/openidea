import { expect, it, vi } from "vitest";
import { specLabels } from "../pages/spec";

vi.mock("../pages/lazyPage", () => ({ lazyPage: () => () => null }));

it.each([true, false])(
  "registers update channel and source controls only for public builds (intranet=%s)",
  async (intranet) => {
    vi.stubGlobal("__OPENIDEA_INTRANET_UPDATES__", intranet);
    try {
      vi.resetModules();
      const { UPDATES_PAGE } = await import("../pages/updates");
      const labels = specLabels(UPDATES_PAGE);
      expect(labels.includes("Update channel")).toBe(!intranet);
      expect(labels.includes("Nightly")).toBe(!intranet);
      expect(labels.includes("Update source")).toBe(!intranet);
      expect(labels.includes("CNB")).toBe(!intranet);
      expect(labels.includes("GitHub")).toBe(!intranet);
      expect(labels).toContain("Check Now");
    } finally {
      vi.unstubAllGlobals();
    }
  },
);
