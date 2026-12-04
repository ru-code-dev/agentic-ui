import type { ReactComponentImplementation } from "@a2ui/react/v0_9";
import {
  MessageProcessor,
  type A2uiMessage,
  type SurfaceModel,
  type ValidationConfig,
} from "@a2ui/web_core/v0_9";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  createdSurfaceIds,
  keyOf,
  namedSurfaceIds,
  updatedSurfaceIds,
} from "../validation/messages.ts";
import { renderCatalog } from "./render-catalog.ts";
import {
  asMessages,
  replay,
  restore,
  validateIn,
  type ValidationResult,
} from "../validation/validate.ts";

export type AtomicSurface = SurfaceModel<ReactComponentImplementation>;

/** The validation settings of a store: a reply may be a part of a surface that later replies complete. */
export const INCREMENTAL_VALIDATION: ValidationConfig = Object.freeze({
  allowOrphanComponents: true,
  allowDanglingReferences: true,
  allowMissingRoot: true,
  allowUnknownElements: false,
});

interface Reply {
  readonly key: string;
  readonly content: string;
  readonly messages: A2uiMessage[];
}

export interface Identity {
  readonly key: string;
  readonly content: string;
}

interface StoreApi {
  readonly validate: (data: unknown, id?: string) => ValidationResult;
}

const ID_PREFIX = "id:";

export const identityOf = (data: unknown, id: string | undefined): Identity => {
  const content = keyOf(data);
  return { key: id === undefined ? content : ID_PREFIX + id, content };
};

const reused = (identity: Identity): ValidationResult => ({
  ok: false,
  errors: [`id '${identity.key.slice(ID_PREFIX.length)}' was already used for another reply`],
});

export interface Acceptance extends Reply {
  readonly created: readonly AtomicSurface[];
  claimed: boolean;
}

/** The store behind `<A2UIStore>`: the replies accepted so far, the surfaces they built and their subscribers. */
export class AtomicStore {
  readonly processor = new MessageProcessor<ReactComponentImplementation>(
    [renderCatalog],
    undefined,
    { validationConfig: INCREMENTAL_VALIDATION },
  );
  private readonly accepted: Acceptance[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly versions = new Map<string, number>();
  private readonly state = replay([]);
  private pending: Reply[] = [];
  private revision = 0;
  private snapshot = this.freshSnapshot();

  check(payload: unknown, id?: string): ValidationResult {
    const identity = identityOf(payload, id);
    const held = this.held(identity);
    if (held !== undefined)
      return held.content === identity.content
        ? { ok: true, messages: held.messages }
        : reused(identity);
    if (this.pending.length === 0) queueMicrotask(() => this.settle());
    const verdict = validateIn(this.state, payload);
    if (verdict.ok) this.pending.push({ ...identity, messages: verdict.messages });
    else this.drop(payload);
    return verdict;
  }

  apply(payload: unknown, id?: string): ValidationResult {
    const identity = identityOf(payload, id);
    const held = this.held(identity);
    return held !== undefined && held.content !== identity.content
      ? reused(identity)
      : this.accept(identity, payload);
  }

  private held(identity: Identity): Reply | undefined {
    return [...this.accepted, ...this.pending].find((reply) => reply.key === identity.key);
  }

  private accept(identity: Identity, payload: unknown): ValidationResult {
    const first = this.pending[0];
    const verdict = first?.key === identity.key ? this.promote(first) : this.validate(payload);
    if (!verdict.ok) return verdict;
    this.processor.processMessages(structuredClone(verdict.messages));
    const created = createdSurfaceIds(verdict.messages).flatMap((id) => this.getSurface(id) ?? []);
    this.accepted.push({ ...identity, messages: verdict.messages, created, claimed: false });
    for (const id of [
      ...createdSurfaceIds(verdict.messages),
      ...updatedSurfaceIds(verdict.messages),
    ])
      this.versions.set(id, this.versionOf(id) + 1);
    this.bump();
    return verdict;
  }

  claim({ key, content }: Identity): Acceptance | undefined {
    const exact = key.startsWith(ID_PREFIX);
    const free = this.accepted.find(
      (reply) => reply.key === key && reply.content === content && (exact || !reply.claimed),
    );
    if (free !== undefined) free.claimed = true;
    return free;
  }

  release(reply: Acceptance): void {
    reply.claimed = false;
  }

  private history(): A2uiMessage[][] {
    return this.accepted.map((reply) => reply.messages);
  }

  private promote(first: Reply): ValidationResult {
    this.pending.shift();
    return { ok: true, messages: first.messages };
  }

  private validate(payload: unknown): ValidationResult {
    this.settle();
    const verdict = validateIn(this.state, payload);
    if (!verdict.ok) this.drop(payload);
    return verdict;
  }

  private settle(): void {
    const checked = this.pending;
    this.pending = [];
    this.drop(checked.flatMap((reply) => reply.messages));
  }

  private drop(payload: unknown): void {
    const held = [...this.history(), ...this.pending.map((reply) => reply.messages)];
    restore(this.state, held, namedSurfaceIds(asMessages(payload)));
  }

  getSurface(id: string): AtomicSurface | undefined {
    return this.processor.getSurface(id);
  }

  versionOf(id: string): number {
    return this.versions.get(id) ?? 0;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getRevision = (): number => this.revision;

  readonly getSnapshot = (): StoreApi => this.snapshot;

  dispose(): void {
    this.processor.dispose();
  }

  private freshSnapshot(): StoreApi {
    return { validate: (data, id) => this.check(data, id) };
  }

  private bump(): void {
    this.revision += 1;
    this.snapshot = this.freshSnapshot();
    for (const listener of this.listeners) listener();
  }
}

export const StoreContext = createContext<AtomicStore | undefined>(undefined);

/**
 * Optional provider around the chat: the surfaces of earlier replies stay known, so a later reply updates one in
 * place by its `surfaceId` and a history re-render never applies a reply twice. Disposes the store on unmount.
 *
 * Replies apply in the order their `<A2UISurface>` mount, so render them oldest first and keep earlier A2UI replies
 * mounted: an update that mounts before the reply that creates its surface fails (it is not retried), which is what a
 * list rendered newest first or a virtualized list that opens at the bottom would do.
 * @param props - `children`: the chat.
 * @returns the children inside the store's context.
 * @example
 * <A2UIStore>{messages.map((m) => <A2UISurface key={m.id} id={m.id} data={m.data} />)}</A2UIStore>
 */
export function A2UIStore({ children }: { readonly children: ReactNode }) {
  const [store] = useState(() => new AtomicStore());
  useEffect(() => {
    return () => store.dispose();
  }, [store]);
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

/**
 * The store's `validate(data, id?)`: `validate` plus the store's checks, so an update is accepted for a surface an
 * earlier reply created and references resolve against this data and the store. With an `id` a reply seen again is
 * the same reply and the same id with other data is rejected; a reply that was not applied under an id holds nothing.
 * @returns the store's API; re-renders its caller when the store changes.
 * @throws when there is no `<A2UIStore>` above the caller.
 */
export function useA2UIStore(): StoreApi {
  const store = useContext(StoreContext);
  if (store === undefined) throw new Error("useA2UIStore() needs an <A2UIStore> above it.");
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
