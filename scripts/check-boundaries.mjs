/**
 * DEC-099: `pnpm check` gate for package boundaries (see scripts/boundaries/scan.mjs).
 * Usage: node scripts/check-boundaries.mjs   (exit 1 + one line per breach)
 */
import { relative } from "node:path";
import { fileURLToPath } from "node:url";
import { findViolations } from "./boundaries/scan.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const violations = findViolations(root);

for (const { rule, file, detail } of violations)
  console.error(`${rule}: ${relative(root, file)}: ${detail}`);
if (violations.length > 0) process.exit(1);
console.log("package boundaries ok");
