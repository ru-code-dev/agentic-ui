/**
 * DEC-057: the helper's local server config. `agent-server.local.toml` at the repo root (gitignored) is created
 * from the committed example (apps/agent-server/agentic-ui-server.example.toml, the manual: every key, its default,
 * its comment) on the first run and never overwritten; any other `--config` path must exist (A4-A07: a typo is an
 * error, not a new file). The server's own `--print-config` gives the effective address (host, port, base path), so
 * the helper never parses TOML itself.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const LOCAL_CONFIG = "agent-server.local.toml";
export const EXAMPLE = fileURLToPath(
  new URL("../../apps/agent-server/agentic-ui-server.example.toml", import.meta.url),
);
const LOCAL_HEADER = [
  "# agent-server.local.toml: your local agent server settings for `pnpm dev` (DEC-057).",
  "# Created from apps/agent-server/agentic-ui-server.example.toml (the manual) on the first run; gitignored.",
  "# Set agent.bin to your qwen CLI (and agent.env / agent.extra_args for its provider), then restart `pnpm dev`.",
  "# Every other key is the example's default, commented out: uncomment a line to change it.",
  "",
];
/** The settings the local file keeps active (table → key); every other setting of the example is commented out. */
const ACTIVE = { server: "port", agent: "bin" };
export const DEFAULT_WEB_PORT = 3458;
export const DEFAULT_WEB_HOST = "127.0.0.1";
export const USAGE = [
  "usage: pnpm dev [--config PATH] [--web-port N] [--web-host HOST]",
  `  --config PATH   agent server config (default: ${LOCAL_CONFIG} at the repo root, created from the example)`,
  `  --web-port N    the playground's port (default ${DEFAULT_WEB_PORT}); the page is http://127.0.0.1:N/agent`,
  `  --web-host HOST the playground's bind host (default ${DEFAULT_WEB_HOST}); 0.0.0.0 reaches it from the LAN`,
  "                  (the agent server always stays on 127.0.0.1; the page proxies /api to it)",
  "  Python: $AGENTIC_UI_PYTHON when set (must be 3.13), else python3.13 or python3 (3.13)",
].join("\n");

/** What to do after the first run, naming the config file `shown` (A4-A07). */
export const editMessage = (shown = LOCAL_CONFIG) =>
  `for an LLM agent edit ${shown}: set agent.bin (the path of your qwen CLI) and agent.env, then restart; without it the page works and the Agent page says what to set`;

/** The change of bracket depth a settings line makes, ignoring strings and the trailing `# comment`. */
function depthChange(line) {
  let change = 0;
  let quote = "";
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quote) {
      if (c === "\\" && quote === '"') i += 1;
      else if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "#") break;
    else if (c === "[" || c === "{") change += 1;
    else if (c === "]" || c === "}") change -= 1;
  }
  return change;
}

/** The text of the local config: the example with every setting commented out except `server.port` and `agent.bin`. */
export function localConfigText(example) {
  let table = "";
  let depth = 0;
  const lines = example.split("\n").map((line) => {
    if (depth === 0) {
      const header = /^\[([^\]]+)\]/.exec(line);
      if (header) {
        table = header[1];
        return line;
      }
      const key = /^([A-Za-z_][\w-]*)\s*=/.exec(line)?.[1];
      if (key === undefined) return line;
      depth += depthChange(line);
      return ACTIVE[table] === key ? line : `# ${line}`;
    }
    depth += depthChange(line);
    return `# ${line}`;
  });
  return [...LOCAL_HEADER, ...lines].join("\n");
}

/**
 * Creates `path` from the example when it is missing and `create` (the default path only): `{ path, created }`;
 * an existing file is kept. A missing path that may not be created, or a write that fails, throws a one-line error.
 */
export function ensureLocalConfig(path, { create = true, example = EXAMPLE } = {}) {
  if (existsSync(path)) return { path, created: false };
  if (!create)
    throw new Error(
      `config ${path} not found (only the default ${LOCAL_CONFIG} is created from the example)`,
    );
  try {
    writeFileSync(path, localConfigText(readFileSync(example, "utf8")));
  } catch (error) {
    throw new Error(`cannot create ${path}: ${error.code ?? error.message}`, { cause: error });
  }
  return { path, created: true };
}

/**
 * `--config PATH` (default: `<root>/agent-server.local.toml`, `isDefault`), `--web-port N` (default 3458) and
 * `--web-host HOST` (default 127.0.0.1, or `$AGENTIC_UI_WEB_HOST`; 0.0.0.0 exposes the page on the LAN, CP-04);
 * `--help` / `-h` → `{ help: true }`.
 */
export function parseArgs(argv, root, env = process.env) {
  const config = join(root, LOCAL_CONFIG);
  const options = {
    config,
    webPort: DEFAULT_WEB_PORT,
    webHost: env.AGENTIC_UI_WEB_HOST || DEFAULT_WEB_HOST,
    isDefault: true,
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--help" || argv[i] === "-h") return { ...options, help: true };
    const [name, inline] = argv[i].split(/=(.*)/s);
    const value = inline ?? argv[(i += 1)];
    if (value === undefined) throw new Error(`${name} needs a value`);
    if (name === "--config") options.config = resolve(value);
    else if (name === "--web-port" && /^\d+$/.test(value)) options.webPort = Number(value);
    else if (name === "--web-host" && value) options.webHost = value;
    else
      throw new Error(
        `unknown option ${name} ${value} (use --config PATH, --web-port N, --web-host HOST, --help)`,
      );
  }
  options.isDefault = options.config === config;
  return options;
}

/**
 * The server address from `--print-config` JSON: `{ origin, health, bind }` for the proxy target, the readiness
 * probe and the free-port check (`bind` = the configured `{ host, port }`). A wildcard bind host is probed on
 * 127.0.0.1. The page calls `/api` (same-origin, proxied), so another base path cannot work and is an error.
 */
export function serverAddress(effective) {
  const { host, port, base_path: basePath } = effective.server;
  const path = /^https?:\/\//.test(basePath) ? new URL(basePath).pathname : basePath;
  if (path.replace(/\/+$/, "") !== "/api")
    throw new Error(
      `server.base_path is "${basePath}"; the page calls /api: set base_path = "/api"`,
    );
  const probe = ["0.0.0.0", "::", ""].includes(host) ? "127.0.0.1" : host;
  const origin = `http://${probe.includes(":") ? `[${probe}]` : probe}:${port}`;
  return { origin, health: `${origin}/api/health`, bind: { host, port } };
}

/** Whether `{ status, body }` is the agent server's /health (JSON with `contractVersion`, A4-A03): 200 or 503. */
export function isAgentHealth({ body }) {
  try {
    return typeof JSON.parse(body)?.contractVersion === "string";
  } catch {
    return false;
  }
}
