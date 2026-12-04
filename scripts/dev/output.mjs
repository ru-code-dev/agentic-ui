/**
 * ROUND §12: what `pnpm dev` prints. Every line of the agent server starts with `[server]` (cyan), every line of
 * the web dev server with `[web]` (magenta); the children get what they need to look the same through a pipe:
 * the server writes its one-line-per-event log (`AGENTIC_UI_LOG_FORMAT=pretty`) and both keep their colours
 * (`FORCE_COLOR=1`) while the helper's own output is a terminal or asks for colour. `NO_COLOR` always wins.
 */

const CYAN = 36;
const MAGENTA = 35;

/** Whether coloured output is wanted: `NO_COLOR` (non-empty) never, `FORCE_COLOR` (not `0`) always, else on a terminal. */
export function colourOn(env, stream = process.stdout) {
  if (env.NO_COLOR) return false;
  if (env.FORCE_COLOR !== undefined) return env.FORCE_COLOR !== "0";
  return stream.isTTY === true;
}

/** `[tag]`, in the ANSI colour `code` when `colour`. */
export const tagged = (tag, code, colour) => (colour ? `\x1b[${code}m[${tag}]\x1b[0m` : `[${tag}]`);

/** The line prefixes of the two children: `{ server, web }`. */
export const prefixes = (colour) => ({
  server: tagged("server", CYAN, colour),
  web: tagged("web", MAGENTA, colour),
});

/** The env the children get on top of `env`: the pretty server log, and the colour the helper's output shows. */
export function childOutputEnv(env, colour = colourOn(env)) {
  const out = { AGENTIC_UI_LOG_FORMAT: env.AGENTIC_UI_LOG_FORMAT ?? "pretty" };
  if (colour && env.FORCE_COLOR === undefined && !env.NO_COLOR) out.FORCE_COLOR = "1";
  return out;
}
