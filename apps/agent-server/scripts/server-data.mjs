/**
 * CF-I3 / DEC-034: the agent server's bundled data is generated from the contract, never hand-edited.
 * `serverData()` = package-relative path → fresh text of every file in src/agentic_ui_server/data/:
 * catalog.json and contract-version.json exactly as atomic-a2ui builds them (read from its dist through the package
 * name), the system prompt (atomic's prompt.md + the server's reply transport, atomic-prompt.mjs), and the A2UI v0.9
 * envelope schemas the Python validator resolves offline (RESEARCH §F.3), read from the installed @a2ui/web_core.
 * DEC-056's contract-version.json is the version every HTTP answer carries (`contractVersion`), the same as the
 * page's and handover/manifest.json's.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { ATOMIC_REPLY_RULES } from "./atomic-prompt.mjs";

export const DATA_DIR = "src/agentic_ui_server/data";

/**
 * A data file atomic-a2ui ships in its dist (`catalog.json`, `prompt.md`, ...), read through the package name; with
 * `ATOMIC_A2UI_DIR` set (`pnpm dev` does, for an atomic developed in a folder of its own, whose install is a copy)
 * from that folder's dist.
 */
const packageFile = (specifier) =>
  readFileSync(
    process.env.ATOMIC_A2UI_DIR
      ? join(process.env.ATOMIC_A2UI_DIR, "dist", specifier.replace(/^atomic-a2ui\//, ""))
      : createRequire(import.meta.url).resolve(specifier),
    "utf8",
  );

/** The server's system prompt: the package prompt (no transport by design) + the server's reply/transport rules. */
const systemPrompt = () => `${packageFile("atomic-a2ui/prompt.md")}\n${ATOMIC_REPLY_RULES}`;

/** An A2UI v0.9 envelope schema shipped inside `@a2ui/web_core` (the installed protocol library), as JSON text. */
const specSchema = (file) => {
  const dir = new URL("./schemas/", import.meta.resolve("@a2ui/web_core/v0_9"));
  const schema = JSON.parse(readFileSync(fileURLToPath(new URL(file, dir)), "utf8"));
  return `${JSON.stringify(schema, null, 2)}\n`;
};

export function serverData() {
  return {
    [`${DATA_DIR}/catalog.json`]: packageFile("atomic-a2ui/catalog.json"),
    [`${DATA_DIR}/contract-version.json`]: packageFile("atomic-a2ui/contract-version.json"),
    [`${DATA_DIR}/system-prompt.md`]: systemPrompt(),
    [`${DATA_DIR}/common_types.json`]: specSchema("common_types.json"),
    [`${DATA_DIR}/server_to_client.json`]: specSchema("server_to_client.json"),
  };
}
