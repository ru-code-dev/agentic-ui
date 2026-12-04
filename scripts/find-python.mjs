/**
 * Prints the Python 3.13 the shell scripts run the server's Python with (the one `pnpm dev` and `pnpm build` use:
 * `$AGENTIC_UI_PYTHON`, else python3.13 / python3 on PATH that is 3.13), or says what to install and exits 1.
 * Usage: node scripts/find-python.mjs
 */
import { findPython } from "./dev/python.mjs";

const found = findPython(process.env);
if (found.error) {
  console.error(found.error);
  process.exitCode = 1;
} else console.log(found.python);
