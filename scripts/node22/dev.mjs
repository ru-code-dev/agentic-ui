/**
 * The `pnpm dev` step of the Node proof (ROUND §6, P-14): in a copy of the project with no Python 3.13 anywhere,
 * `pnpm dev` still starts the playground and says in one line that the agent server needs Python 3.13; the page
 * answers, nothing answers at `/api/health` as an agent server, and Ctrl+C ends it with 0.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";

const STARTED = /\(Ctrl\+C stops it\)/;

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

/** Runs `pnpm dev` in `clone` with `env`; throws what is wrong, with the output; resolves with the output. */
export async function devWithoutPython(clone, env) {
  const port = await freePort();
  const child = spawn("pnpm", ["dev", "--web-port", String(port)], {
    cwd: clone,
    env,
    detached: true,
  });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => (output += data));
  const exited = new Promise((resolve) =>
    child.once("close", (code, signal) => resolve(code ?? signal)),
  );
  const fail = (what) => new Error(`pnpm dev without Python: ${what}; its output:\n${output}`);
  try {
    for (const end = Date.now() + 180_000; !STARTED.test(output); await delay(200)) {
      if ((await Promise.race([exited, delay(0, undefined)])) !== undefined)
        throw fail("it stopped before the playground was up");
      if (Date.now() > end) throw fail("the playground did not start in 180 s");
    }
    const page = await fetch(`http://127.0.0.1:${port}/`);
    if (!page.ok) throw fail(`the page answered HTTP ${page.status}`);
    const health = await fetch(`http://127.0.0.1:${port}/api/health`).then((answer) =>
      answer.text(),
    );
    if (health.includes("contractVersion")) throw fail("something answers /api/health as a server");
    const saying = output.split("\n").filter((line) => /Python 3\.13/.test(line));
    if (saying.length !== 1) throw fail(`${saying.length} lines name Python 3.13, one expected`);
    if (/agent server started|agent server is up/.test(output))
      throw fail("an agent server started");
    process.kill(-child.pid, "SIGINT");
    const code = await Promise.race([exited, delay(30_000, "timeout")]);
    if (code !== 0) throw fail(`Ctrl+C ended it with ${code}, 0 expected`);
    return output;
  } finally {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      // gone already
    }
  }
}
