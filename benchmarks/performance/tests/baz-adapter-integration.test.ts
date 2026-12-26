import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = resolve(fileURLToPath(new URL("../../../", import.meta.url)));

test("baz adapter records supported and unsupported workload outcomes", () => {
  const parent = mkdtempSync(join(tmpdir(), "kokow-baz-adapter-integration-"));
  const output = join(parent, "run");
  try {
    const raw = execFileSync(process.execPath, [
      "--experimental-strip-types",
      join(root, "benchmarks", "performance", "harness", "runner.ts"),
      "--framework", "baz",
      "--profile", "quick",
      "--workload", "http.plaintext,routing.wildcard",
      "--duration", "150",
      "--warmup", "100",
      "--repeats", "1",
      "--concurrency", "1",
      "--monitoring", "off",
      "--max-load-cpu", "500",
      "--output", output,
    ], { cwd: root, encoding: "utf8", timeout: 120_000, windowsHide: true });
    const result = JSON.parse(raw) as { status: string; runDir: string };
    assert.equal(result.status, "NOT_SUPPORTED", raw);
    assert.equal(result.runDir, output);
    const summary = JSON.parse(readFileSync(join(output, "summary.json"), "utf8")) as { observations: Array<{ workload: string; status?: string; successful?: number }> };
    const supported = summary.observations.find(row => row.workload === "http.plaintext");
    const unsupported = summary.observations.find(row => row.workload === "routing.wildcard");
    assert.ok(supported && (supported.successful ?? 0) > 0);
    assert.equal(unsupported?.status, "NOT_SUPPORTED");
    assert.ok(existsSync(join(output, "evidence-validation.json")));
    const evidence = JSON.parse(readFileSync(join(output, "evidence-validation.json"), "utf8")) as { ok: boolean; checksumVerified: boolean };
    assert.equal(evidence.ok, true);
    assert.equal(evidence.checksumVerified, true);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});
