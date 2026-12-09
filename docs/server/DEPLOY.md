# DEPLOY — agent server + playground on one machine

Everything the owner needs to run the agent server (`agentic-ui-server.pyz`, Python 3.13, stdlib only) next to the
static playground build. Every repo path, command, CLI flag and config key named here is checked by
`scripts/docs-refs.test.mjs` (a renamed flag or key fails `pnpm check`). Server-side paths (`/opt/...`, `/etc/...`,
`/var/...`) are examples; pick your own.

| Piece | Built by (dev machine) | On the server |
| --- | --- | --- |
| agent server | `pnpm build` → `apps/agent-server/dist/agentic-ui-server.pyz` | one file + one TOML config + a systemd unit |
| playground | `pnpm build` → `apps/playground/dist/` | the folder copied into any folder of a static host (section 6) |
| hand-over bundle | `pnpm build && pnpm run handover` → `handover/` (gitignored) | not needed by our server (it is for a production backend) |

Dev machine (builds everything, once): Node 22.16 or newer, pnpm 10, `pnpm install --frozen-lockfile` in the repo root,
and a `python3.13` on PATH for the server's own files (the `.pyz`, `fallback.json`, `SERVER-CONTRACT.md`; `pnpm run
handover` then writes the validator cases and `handover/`). Without a Python 3.13, `pnpm build` builds the packages, the
server's data and the static playground and prints one line saying that it skipped those.

## 1. Install Python 3.13 (once)

The pyz needs only a Python 3.13 interpreter, no pip packages, no venv.

```sh
# Debian 13 / Ubuntu 25.04+: the distribution package
sudo apt install python3.13
# Ubuntu 24.04: the deadsnakes PPA
sudo add-apt-repository ppa:deadsnakes/ppa && sudo apt update && sudo apt install python3.13
python3.13 --version            # Python 3.13.x
```

The custom Qwen CLI needs Node.js (24.x like the dev machine) when its entry is a `.js` file (`agent.node`).

## 2. Copy the pyz

```sh
# once, on the server: service user, its state + cache dirs (section 4 runs before systemd creates them), install dirs
ssh server 'sudo useradd --system --home /var/lib/agentic-ui agentic-ui'
ssh server 'sudo install -d -o agentic-ui -g agentic-ui /var/lib/agentic-ui /var/cache/agentic-ui'
ssh server 'sudo install -d -o "$(id -un)" /opt/agentic-ui && sudo install -d /etc/agentic-ui'
pnpm build                                           # dev machine, repo root (a python3.13 on PATH makes the pyz)
scp apps/agent-server/dist/agentic-ui-server.pyz server:/opt/agentic-ui/agentic-ui-server.pyz.new
ssh server 'python3.13 /opt/agentic-ui/agentic-ui-server.pyz.new --version'
# agentic-ui-server 0.1.0 (urn:atomic-a2ui:v1 sha256:<12 hex>) = contractVersion in handover/manifest.json
ssh server 'mv /opt/agentic-ui/agentic-ui-server.pyz.new /opt/agentic-ui/agentic-ui-server.pyz'
```

Nothing else is copied: the contract, the system prompt and the A2UI schemas are inside the pyz. The service user
`agentic-ui` owns `/var/lib/agentic-ui` (chat cwds, the fork's home) and `/var/cache/agentic-ui` (materialised prompt);
an unwritable `agent.cache_dir` stops `--check-agent` with `PermissionError`.

## 3. Config for the custom Qwen fork (`/etc/agentic-ui/server.toml`)

Precedence: code defaults < this TOML (`--config`) < env `AGENTIC_UI_*` < CLI flags. Every key with its default:
`apps/agent-server/agentic-ui-server.example.toml`. Unknown keys are errors. No provider, model, auth method or
mode is set by default (SV-C15): the fork brings its own provider and model. Do not copy the provider flags the tests compose
(they exist for stock qwen against a local test LLM endpoint).

```toml
[server]
host = "127.0.0.1"
port = 8787
base_path = "/api"          # the playground's api/ is forwarded here (section 6)

[agent]
bin = "/opt/custom-qwen/bin/cli.js"     # the fork's CLI; .js runs with agent.node
node = "/usr/bin/node"
acp_flag = "--acp"                      # "--experimental-acp" for old builds
extra_args = []                         # fork-specific flags only (no provider flags needed)
home = "/var/lib/agentic-ui/qwen-home"  # the fork's profile dir (written to every agent.env_names.home name)
env = { QWEN_SANDBOX = "false", QWEN_CODE_SUPPRESS_YOLO_WARNING = "1" }
model = ""                              # optional: a model name of the fork's own list; "" = the fork's default
work_root = "/var/lib/agentic-ui/chats" # one empty cwd per chat
cache_dir = "/var/cache/agentic-ui"     # the materialised system prompt + settings overlay

[agent.env_names]                       # only if the fork renamed the QWEN_* variables
home = ["QWEN_HOME"]
system_prompt = ["QWEN_SYSTEM_MD"]

[limits]
max_live_agents = 4                     # one CLI process per chat (~180 MB each), LRU + idle reaper

[log]
level = "INFO"
```

`agent.bin` may be a symlink (e.g. a `current` link to the active release): the server spawns its real path,
because qwen-code started through a symlinked entry exits without output.

Secrets of the fork (API keys) go into an env file read by systemd (`EnvironmentFile`), never into the TOML;
`agent.inherit_env = true` (default) passes them to the CLI. Values of env vars named `*_KEY`, `*_TOKEN`, `*_SECRET`
or `*PASSWORD*` are redacted from the moment the settings load; a key variable with another name goes into
`agent.env_names.secrets = ["FORK_LICENSE"]`. Verify the effective settings (secrets masked):

```sh
python3.13 /opt/agentic-ui/agentic-ui-server.pyz --print-config --config /etc/agentic-ui/server.toml
```

## 4. Smoke against the fork (before the first start, after every fork upgrade)

The fork binary was not available during development; this is the one check left for the owner (P2-I2).

```sh
sudo -u agentic-ui python3.13 /opt/agentic-ui/agentic-ui-server.pyz --check-agent --config /etc/agentic-ui/server.toml
# JSON report: "ok": true, agentInfo, authMethods, modes, model (the fork's current model), "stopReason": "end_turn", "text": "OK"
sudo -u agentic-ui python3.13 /opt/agentic-ui/agentic-ui-server.pyz --check-agent --config /etc/agentic-ui/server.toml --text 'Reply with exactly: OK'
```

Then one HTTP turn on the running service (section 5): it must return `"status": "ok"` with `messages`:

```sh
curl -s http://127.0.0.1:8787/api/prompt -H 'Content-Type: application/json' \
  -d '{"chatId":"smoke-1","text":"Имя,Сумма\nАнна,1200\n\nПокажи таблицей с итогом."}'
```

If `ok` is false: `--log-level DEBUG --set log.acp_wire=true` shows every ACP frame (redacted); differing flags or
env names go into `agent.acp_flag`, `agent.extra_args`, `agent.env_names`.

## 5. systemd unit (`/etc/systemd/system/agentic-ui.service`)

```ini
[Unit]
Description=agentic-ui agent server
After=network.target

[Service]
User=agentic-ui
ExecStart=/usr/bin/python3.13 /opt/agentic-ui/agentic-ui-server.pyz --config /etc/agentic-ui/server.toml
EnvironmentFile=-/etc/agentic-ui/agent.env
Environment=XDG_STATE_HOME=/var/lib/agentic-ui/state XDG_CACHE_HOME=/var/cache/agentic-ui
StateDirectory=agentic-ui
CacheDirectory=agentic-ui
Restart=on-failure
KillMode=mixed
TimeoutStopSec=20

[Install]
WantedBy=multi-user.target
```

`sudo systemctl daemon-reload && sudo systemctl enable --now agentic-ui`. SIGTERM closes the HTTP server and every
agent process (own process groups); `KillMode=mixed` lets the server do that before systemd kills leftovers.

## 6. nginx and the static playground (owner's routing)

**The static playground.** `pnpm build` writes `apps/playground/dist/`: plain files, one `index.html` per route
(`agent/index.html`, `components/flex/index.html`, `preview/examples/01-client-card/index.html`, ...), every asset and the `/preview` iframe
addressed relative to the folder. Copy the folder into any folder of any static host (`rsync -a --delete
apps/playground/dist/ server:/var/www/site/atomic-a2ui/playground/` serves it at `https://some-server.com/atomic-a2ui/playground/`;
the server root works the same). Nothing is configured on the host: no `try_files`, no rewrite, no base path to build
in; a reload or a deep link (`…/playground/agent`, `…/playground/components/flex/`) finds its own `index.html`. Without an
agent server everything works except the Agent page and the Live mode of an integration, which show "Нет агент-сервера"
and stay usable; the page asks `api/health` and shows the notice, «Проверить снова» asks again.

**The one forwarding rule.** The page calls the agent server at `api/` next to itself: `…/playground/api/prompt`, ...
(`/api/prompt` at the server root). The host forwards that one path to the server and nothing else. The server keeps its
default `base_path = "/api"`; the rule maps the folder's `api/` onto it. A `/prompt` turn waits for the whole agent
turn incl. repairs (`timeouts.request_s` = 600 s by default), so the proxy timeout must be longer: keep
`proxy_read_timeout` ≥ `timeouts.request_s` + a margin (660 s below). With a shorter one the client gets a 504 while
the server keeps working; its retry of the same prompt then joins the still running request instead of starting a
second agent turn (`SERVER-CONTRACT.md` "Duplicate retry"), and a deploy restart answers 503 `shutting_down`.

```nginx
# the playground copied to /var/www/site/atomic-a2ui/playground/ (root /var/www/site): only the API needs a rule
location /atomic-a2ui/playground/api/ {
    proxy_pass http://127.0.0.1:8787/api/;   # the URI part replaces the folder's api/: …/playground/api/prompt → /api/prompt
    proxy_read_timeout 660s;
    proxy_send_timeout 660s;
    client_max_body_size 1m;                 # = server.max_body_bytes
}
# the playground at the server root: the same rule for /api/
location /api/ {
    proxy_pass http://127.0.0.1:8787;        # no URI part: the full /api/... path reaches the server
    proxy_read_timeout 660s;
    proxy_send_timeout 660s;
    client_max_body_size 1m;
}
```

An API on another origin (`https://someserver.com/agent-api`): put its absolute URL into `AGENT_API_BASE`
(`apps/playground/src/agent/endpoint.ts`, compiled into the page) and list the playground's origin in
`server.cors_origins`.

Images (A5-08): the agent UI renders model output. An `Avatar` `src` is any URL a reply carries (also composed from
pasted data with `formatString`), and the browser loads it on render with no click. The page that shows agent UI
(the playground here, the host page in production) MUST send a Content-Security-Policy that limits images to its
own hosts. List the image hosts the agent may show; the host owns CSP as it owns auth:

```nginx
location / {
    add_header Content-Security-Policy "img-src 'self' data: https://images.example.com" always;
    # ... the static folder as above
}
```

## 7. Health check

```sh
curl -s http://127.0.0.1:8787/api/health
# {"status": "ok", "version": "...", "agentFound": true, "liveSessions": 0, "maxLiveAgents": 4, "contractVersion": "urn:atomic-a2ui:v1 sha256:<12 hex>"}
```

HTTP 503 with `"status": "degraded"` when `agent.bin` is not found. Use it for monitoring and after every restart.

## 8. Logs

Everything goes to stderr → journald: `journalctl -u agentic-ui -f`. One line per event: the time, a kind symbol,
the chat (the 6 characters that tell chats apart: after the `chat-` prefix of a playground id; an internal chat
such as the models probe by its name), the event and short details — request in `→` (endpoint, prompt size / action name),
agent process `·` (started pid / exited code), reply ok `✓` (surfaces, duration, repairs), repair `↻` (n/max, error
count, the first error), warning `⚠` (a refused request such as 409 `unknown_chat`, a cap hit, a
cancel), error/fallback `✗` (reason, the last error), server lifecycle `●` (listening address, catalog, contract
version; stopping), plain info `·` (the history rebuilt after a 409 `unknown_chat`: the normal recovery). `[log] format` / `AGENTIC_UI_LOG_FORMAT`: `pretty` (the lines above, coloured by kind on a
terminal; `NO_COLOR` turns colour off, `FORCE_COLOR` turns it on through a pipe) or `json` (one object per line with
the same fields: `time` ISO UTC, `level`, `kind`, `chat` in full, `event`, each detail as a field, `logger`; for
journald / a log collector); the default `auto` is pretty on a terminal and json otherwise. `[log] level` /
`AGENTIC_UI_LOG_LEVEL` (`--log-level DEBUG` for one run): INFO keeps one line per event; DEBUG adds the full
payloads (the effective config, the spawn argv + env keys, the prompts and replies, the problem lists of every
invalid reply, the 2xx access lines, an idle keep-alive socket timing out, the handshake, the agent's stderr — one record per
burst, ANSI colours stripped, its lines joined by `⏎`) and, with `log.acp_wire = true`, every ACP frame (truncated).
Secrets are redacted from every record; no LLM endpoint or key is ever logged.

## 9. Upgrade

1. `pnpm build` on the dev machine (the contract, prompt and data are regenerated into the pyz).
2. Copy as `agentic-ui-server.pyz.new`, check `--version`, keep the old file as `agentic-ui-server.pyz.prev`, `mv` the
   new one in place, `sudo systemctl restart agentic-ui`, then the health check and one `/prompt` (section 4).
3. Deploy the playground build of the same commit: the page embeds the contract version at build time and shows a
   version-mismatch placeholder instead of rendering when the server's `contractVersion` differs (DEC-056).
4. Rollback: move `agentic-ui-server.pyz.prev` back and restart.
5. A production backend that replaces our server takes `handover/` instead: when `contentHash` in
   `handover/manifest.json` changes, it replaces all files (no changelog).
