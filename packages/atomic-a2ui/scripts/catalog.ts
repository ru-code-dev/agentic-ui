import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { catalogJson, contractVersion } from "./contract-version.ts";
import { buildPrompt } from "./prompt.ts";

export function writeArtifacts(outDir: string): void {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "catalog.json"), catalogJson());
  writeFileSync(
    join(outDir, "contract-version.json"),
    `${JSON.stringify({ contractVersion: contractVersion() }, null, 2)}\n`,
  );
  writeFileSync(join(outDir, "prompt.md"), buildPrompt());
}

writeArtifacts("dist");
