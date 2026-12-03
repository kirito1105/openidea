// @vitest-environment node
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const cli = fileURLToPath(new URL("./intranet-package.ts", import.meta.url));
const temps: string[] = [];
const version = "0.1.57-dev.6";
const zipName = "OpenIDEA-Dev_0.1.57-dev.6_windows-x64.zip";
const exeName = "OpenIDEA Dev_0.1.57-dev.6_x64-setup.exe";
const msiName = "OpenIDEA Dev_0.1.57-dev.6_x64_en-US.msi";
const compound = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
function temporary() {
  const dir = mkdtempSync(join(tmpdir(), "openidea-zip-"));
  temps.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function packageCli(dir: string, notes: string) {
  return spawnSync(process.execPath, [cli, "--version", version, "--arch", "x64", "--from", dir, "--notes", notes], {
    encoding: "utf8",
  });
}

describe("intranet ZIP packaging", () => {
  it("resolves the Tauri target folder and both architecture-specific filenames", async () => {
    const { intranetArtifactNames, bundleDirectory } = await import("./intranet-package.ts");
    expect(intranetArtifactNames(version, "arm64")).toEqual({
      exe: "OpenIDEA Dev_0.1.57-dev.6_arm64-setup.exe",
      msi: "OpenIDEA Dev_0.1.57-dev.6_arm64_en-US.msi",
      zip: "OpenIDEA-Dev_0.1.57-dev.6_windows-arm64.zip",
    });
    expect(bundleDirectory("custom-target")).toBe(join("custom-target", "release", "bundle"));
    expect(bundleDirectory("custom-target", "aarch64-pc-windows-msvc")).toBe(
      join("custom-target", "aarch64-pc-windows-msvc", "release", "bundle"),
    );
    expect(() => intranetArtifactNames("../1.2.3", "x64")).toThrow();
    expect(() => intranetArtifactNames(version, "ia32")).toThrow();
  });

  it("rejects blank or non-UTF-8 notes and preserves the existing ZIP on failed input validation", async () => {
    const { readIntranetNotes } = await import("./intranet-package.ts");
    const dir = temporary();
    const notes = join(dir, "说明.md");
    for (const input of [Buffer.from([0xff]), Buffer.from(" \r\n"), Buffer.from("x".repeat(16_001))]) {
      writeFileSync(notes, input);
      expect(() => readIntranetNotes(notes)).toThrow();
    }
    writeFileSync(notes, "Valid notes");
    writeFileSync(join(dir, exeName), "MZtest installer");
    writeFileSync(join(dir, zipName), "prior delivery");
    const failed = packageCli(dir, notes);
    expect(failed.status).not.toBe(0);
    expect(failed.stderr).toContain(msiName);
    expect(readFileSync(join(dir, zipName), "utf8")).toBe("prior delivery");
    expect(readdirSync(dir).sort()).toEqual([exeName, zipName, "说明.md"].sort());
    writeFileSync(join(dir, msiName), "a text file renamed as an MSI");
    const invalid = packageCli(dir, notes);
    expect(invalid.status).not.toBe(0);
    expect(invalid.stderr).toContain(msiName);
    expect(readFileSync(join(dir, zipName), "utf8")).toBe("prior delivery");
  });

  it.skipIf(process.platform !== "win32")(
    "packs existing files into three flat ZIP entries without changing bytes",
    () => {
      const dir = temporary();
      const notes = join(temporary(), "版本 (手写).md");
      const data = [Buffer.from("MZ\0test"), compound, Buffer.from("\ufeff# 发布说明\r\n\r\n末行\n")];
      writeFileSync(join(dir, exeName), data[0]!);
      writeFileSync(join(dir, msiName), data[1]!);
      writeFileSync(notes, data[2]!);
      for (let i = 0; i < 2; i++) {
        const packed = packageCli(dir, notes);
        expect(packed.stderr).toBe("");
        expect(packed.status).toBe(0);
        expect(packed.stdout).toContain(join(dir, zipName));
      }
      const zip = join(dir, zipName);
      expect(readFileSync(zip).subarray(0, 4)).toEqual(Buffer.from("PK\x03\x04"));
      const entries = [exeName, msiName, "RELEASE_NOTES.md"];
      expect(execFileSync("tar.exe", ["-tf", zip], { encoding: "utf8" }).trim().split(/\r?\n/)).toEqual(entries);
      const hash = (input: Buffer) => createHash("sha256").update(input).digest("hex");
      for (const [i, name] of entries.entries())
        expect(hash(execFileSync("tar.exe", ["-xOf", zip, name]))).toBe(hash(data[i]!));
      expect(readdirSync(dir).sort()).toEqual([exeName, msiName, zipName].sort());
    },
  );

  it.skipIf(process.platform !== "win32")(
    "packs a completed ARM64 Tauri build from its format subdirectories",
    async () => {
      const { bundleDirectory, intranetArtifactNames, writeIntranetPackage } = await import("./intranet-package.ts");
      const from = bundleDirectory(temporary(), "aarch64-pc-windows-msvc");
      const names = intranetArtifactNames(version, "arm64");
      mkdirSync(join(from, "nsis"), { recursive: true });
      mkdirSync(join(from, "msi"));
      writeFileSync(join(from, "nsis", names.exe), "MZ arm64 fixture");
      writeFileSync(join(from, "msi", names.msi), compound);
      const archive = writeIntranetPackage(version, "arm64", from, Buffer.from("ARM release"), "bundle");
      expect(archive).toBe(join(from, names.zip));
      expect(execFileSync("tar.exe", ["-tf", archive], { encoding: "utf8" }).trim().split(/\r?\n/)).toEqual([
        names.exe,
        names.msi,
        "RELEASE_NOTES.md",
      ]);
    },
  );
});
