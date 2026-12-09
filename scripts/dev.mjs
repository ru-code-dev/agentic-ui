/**
 * DEC-057 `pnpm dev`: the agent server and the playground dev server together, in one terminal.
 * Server config: `agent-server.local.toml` at the repo root (gitignored; created from
 * apps/agent-server/agentic-ui-server.example.toml on the first run; edit it for an LLM
 * (agent.bin, agent.env)); another `--config` path must exist. Python: $AGENTIC_UI_PYTHON when set (must be 3.13), else the first of
 * python3.13, python3 that is 3.13. Both children run in the project-local env of scripts/workflow-env.sh
 * (SV-C18), read by the helper itself: nothing to source, no setup-extras.sh. Both ports must be free before
 * anything starts. Ctrl+C (also Ctrl+\, a closed terminal, SIGTERM) stops both; a child that dies stops the other,
 * with its exit code and last lines; a helper that dies takes them along (guard.mjs). A fresh clone has no server
 * data (a build output): the helper writes it from the packages' dist before the server starts. The page reads the
 * packages' source (hot reload) and regenerates atomic's contract files when a schema is edited (the dev server's
 * dev-contract.ts); the helper watches those files (refresh.mjs), syncs the server's data again and restarts the
 * server, so a schema edit reaches the page and the server's `contractVersion` within about a second.
 * Output: every server line starts with `[server]` (cyan), every web line with `[web]` (magenta); the server logs
 * one pretty line per event and both keep their colours (dev/output.mjs; NO_COLOR is respected).
 * Usage: node scripts/dev.mjs [--config PATH] [--web-port N] [--help]
 */
import { spawnSync } from "node:child_process";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  editMessage,
  ensureLocalConfig,
  isAgentHealth,
  parseArgs,
  serverAddress,
  USAGE,
} from "./dev/config.mjs";
import { buildMissingPackages } from "./build-missing-packages.mjs";
import { projectEnv } from "./dev/env.mjs";
import { guardChildren } from "./dev/guard.mjs";
import { childOutputEnv, colourOn, prefixes } from "./dev/output.mjs";
import { portsInUse } from "./dev/ports.mjs";
import { findPython } from "./dev/python.mjs";
import { contractDir, contractVersionIn, syncServerData, watchContract } from "./dev/refresh.mjs";
import { supervise } from "./dev/supervise.mjs";

/** The signals that are a stop request: Ctrl+C, SIGTERM, a closed terminal, Ctrl+\ (A4b-D1). */
export const STOP_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP", "SIGQUIT"];

const log = (line) => console.log(`dev: ${line}`);
const fail = (line, code = 1) => {
  console.error(`dev: ${line}`);
  return code;
};

/** The effective server settings (`--print-config`): parsed JSON, or a one-line error with the exit code. */
function effectiveConfig(python, config, env, root) {
  const run = spawnSync(python, ["-m", "agentic_ui_server", "--print-config", "--config", config], {
    cwd: root,
    env,
    encoding: "utf8",
  });
  if (run.status !== 0) return { error: (run.stderr || run.stdout).trim(), code: run.status ?? 1 };
  try {
    return { settings: JSON.parse(run.stdout) };
  } catch {
    const said = run.stdout.trim().split("\n")[0].slice(0, 80);
    return {
      error: `${python} --print-config printed no JSON ("${said}"): is it Python 3.13?`,
      code: 1,
    };
  }
}

/**
 * The web child: `vp dev` of the playground on `host`:`port` (default 127.0.0.1, DEV-D3). CP-04 (LIVE): pass
 * `--web-host 0.0.0.0` (or set it in the config) to reach the page from the LAN; the readiness probe stays on
 * 127.0.0.1 since a wildcard bind answers there too. The agent server always stays on 127.0.0.1 (the page proxies
 * `/api` to it), so only the web port is exposed.
 */
export const webSpec = (root, port, env, origin, host = "127.0.0.1") => ({
  name: "web",
  cmd: join(root, "apps", "playground", "node_modules", ".bin", "vp"),
  args: ["dev", "--host", host, "--port", String(port), "--strictPort"],
  cwd: join(root, "apps", "playground"),
  env: { ...env, AGENT_SERVER_URL: origin ?? "" },
  ready: `http://127.0.0.1:${port}/`,
});

/** The helper; resolves with its exit code. */
export async function main(argv, root) {
  let options;
  try {
    options = parseArgs(argv, root);
  } catch (error) {
    return fail(error.message, 2);
  }
  if (options.help) return (console.log(USAGE), 0);
  const shown = relative(root, options.config) || options.config;
  try {
    if (ensureLocalConfig(options.config, { create: options.isDefault }).created) {
      log(`created ${shown} from the example`);
      log(editMessage(shown));
    }
  } catch (error) {
    return fail(error.message, 2);
  }
  const env = { ...projectEnv(root), PYTHONPATH: join(root, "apps", "agent-server", "src") };
  const found = findPython(env);
  // No Python 3.13 and none asked for: the playground alone (the Agent page says "no agent server"); a
  // $AGENTIC_UI_PYTHON that does not work is the owner's explicit choice and stays an error (A4-A05).
  const serverless = found.error !== undefined && !env.AGENTIC_UI_PYTHON;
  if (found.error && !serverless) return fail(found.error);
  const built = buildMissingPackages(root, env, log);
  if (built !== 0) return fail(`building the packages failed (exit ${built})`);
  let address;
  if (serverless) log(`agent server not started: ${found.error}; the playground runs without it`);
  else {
    try {
      log(await syncServerData(root, env));
    } catch (error) {
      return fail(`syncing the server's data failed: ${error.message}`);
    }
    const effective = effectiveConfig(found.python, options.config, env, root);
    if (effective.error) return fail(`${shown}: ${effective.error}`, effective.code);
    try {
      address = serverAddress(effective.settings);
    } catch (error) {
      return fail(`${shown}: ${error.message}`, 2);
    }
  }
  const taken = await portsInUse([
    ...(serverless
      ? []
      : [{ ...address.bind, what: `server.port of ${shown}; an earlier run still going?` }]),
    { port: options.webPort, host: options.webHost, what: "--web-port" },
  ]);
  if (taken) return fail(taken);
  if (!serverless) log(`Python ${found.version} (${found.python}), config ${shown}`);

  const colour = colourOn(process.env);
  const childEnv = { ...env, ...childOutputEnv(process.env, colour) };
  const tags = prefixes(colour);
  const web = {
    ...webSpec(root, options.webPort, childEnv, address?.origin, options.webHost),
    prefix: tags.web,
  };
  // `on`, not `once`: a second Ctrl+C while stopping must not kill the helper before its children.
  const stop = new Promise((resolve) => {
    for (const signal of STOP_SIGNALS) process.on(signal, resolve);
  });
  const unguard = guardChildren();
  const code = await supervise({
    server: serverless
      ? undefined
      : {
          name: "agent server",
          cmd: found.python,
          args: ["-m", "agentic_ui_server", "--config", options.config],
          cwd: root,
          env: childEnv,
          prefix: tags.server,
          ready: address.health,
          accept: isAgentHealth,
        },
    web,
    stop,
    log,
    write: (line) => console.log(line),
    onServerReady: ({ status, body }) => {
      if (status === 200) return log(`agent server is up: ${address.health}`);
      log(`agent server is up but not ready (HTTP ${status}): ${body.slice(0, 200)}`);
      log(editMessage(shown));
    },
    onRefresh: ({ restartServer }) =>
      watchContract({
        dir: contractDir(root),
        onChange: () => {
          log(
            `the contract changed (${contractVersionIn(contractDir(root))}): syncing the server's data`,
          );
          restartServer(async () => log(await syncServerData(root, env)));
        },
      }),
    onReady: () => {
      if (serverless) log(`page ${web.ready}   (Ctrl+C stops it)`);
      else log(`agent server ${address.origin}/api   page ${web.ready}agent   (Ctrl+C stops both)`);
      if (["0.0.0.0", "::", ""].includes(options.webHost))
        log(`page also on the LAN: http://<this-machine-ip>:${options.webPort}/agent`);
    },
  });
  unguard();
  return code;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exitCode = await main(
    process.argv.slice(2),
    fileURLToPath(new URL("..", import.meta.url)),
  );
