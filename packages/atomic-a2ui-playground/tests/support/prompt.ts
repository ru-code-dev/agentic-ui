import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

export const atomicPrompt = readFileSync(
  createRequire(import.meta.url).resolve("atomic-a2ui/prompt.md"),
  "utf8",
);
