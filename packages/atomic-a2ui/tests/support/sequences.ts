import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { components, create, data, remove } from "./render.tsx";

/** A chat of valid replies and what each surface holds after it, built from a seed (mulberry32). */
export interface Chat {
  readonly steps: A2uiMessage[][];
  /** surfaceId → component ids, for the surfaces alive at the end. */
  readonly alive: Map<string, string[]>;
  /** Surfaces some step deleted and no later step re-created. */
  readonly deleted: string[];
}

export type Random = () => number;

export const seeded = (seed: number): Random => {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const pick = <T>(random: Random, from: readonly T[]): T =>
  from[Math.floor(random() * from.length)]!;

export const text = (id: string) => ({ id, component: "Text", text: id });
export const root = (children: readonly string[]) => ({
  id: "root",
  component: "Flex",
  direction: "column",
  children: [...children],
});

const creation = (surfaceId: string, children: readonly string[]): A2uiMessage[] => [
  create(surfaceId),
  components(surfaceId, [root(children), ...children.map(text)]),
  data(surfaceId, "/n", children.length),
];

/** One valid follow-up to `alive`; `deleted` grows when it deletes. */
function followUp(random: Random, alive: Map<string, string[]>, deleted: string[]): A2uiMessage[] {
  const ids = [...alive.keys()];
  const kind =
    ids.length === 0
      ? "create"
      : pick(random, ["create", "grow", "data", "delete", "recreate", "relink"]);
  if (kind === "create") {
    const surfaceId = `s${alive.size + deleted.length + 1}`;
    const children = Array.from({ length: 1 + Math.floor(random() * 3) }, (_, i) => `c${i}`);
    alive.set(surfaceId, ["root", ...children]);
    return creation(surfaceId, children);
  }
  const surfaceId = pick(random, ids);
  const held = alive.get(surfaceId)!;
  if (kind === "grow") {
    const added = `c${held.length}`;
    alive.set(surfaceId, [...held, added]);
    return [components(surfaceId, [root([...held.slice(1), added]), text(added)])];
  }
  if (kind === "data") return [data(surfaceId, `/k${Math.floor(random() * 4)}`, random())];
  if (kind === "relink") return [components(surfaceId, [root(held.slice(1, 2))])];
  alive.delete(surfaceId);
  if (kind === "delete") {
    deleted.push(surfaceId);
    return [remove(surfaceId)];
  }
  alive.set(surfaceId, ["root", "c0"]);
  return [remove(surfaceId), ...creation(surfaceId, ["c0"])];
}

export function chat(seed: number, length = 1 + (seed % 5)): Chat {
  const random = seeded(seed);
  const alive = new Map<string, string[]>();
  const deleted: string[] = [];
  const steps = Array.from({ length }, () => followUp(random, alive, deleted));
  return { steps, alive, deleted: deleted.filter((id) => !alive.has(id)) };
}

/** Each cross-reply rule broken in exactly one way on top of a valid chat, or undefined when the chat lacks the setup. */
export const BREAKS: Record<string, (chat: Chat, random: Random) => A2uiMessage[] | undefined> = {
  "updateComponents of a surface no reply created": () => [components("nowhere", [text("root")])],
  "updateDataModel of a surface no reply created": () => [data("nowhere", "/x", 1)],
  "an update of a surface an earlier reply deleted": ({ deleted }, random) =>
    deleted.length === 0 ? undefined : [data(pick(random, deleted), "/x", 1)],
  "a child no reply defined, in a follow-up of a held surface": ({ alive }, random) =>
    alive.size === 0 ? undefined : [components(pick(random, [...alive.keys()]), [root(["ghost"])])],
  "createSurface of a surface a reply already holds": ({ alive }, random) =>
    alive.size === 0 ? undefined : creation(pick(random, [...alive.keys()]), ["c0"]),
  "a component that an earlier reply defined, named by its old id after a delete and re-create": (
    { alive },
    random,
  ) => {
    const grown = [...alive.entries()].filter(([, held]) => held.length > 2);
    if (grown.length === 0) return undefined;
    const [surfaceId, held] = pick(random, grown);
    return [
      remove(surfaceId),
      ...creation(surfaceId, ["c0"]),
      components(surfaceId, [root([held.at(-1)!])]),
    ];
  },
};
