import type {
  A2uiMessage,
  Catalog,
  ComponentApi,
  FunctionApi,
  SurfaceModel,
  ValidationConfig,
} from "@a2ui/web_core/v0_9";
import { MessageProcessor } from "@a2ui/web_core/v0_9";
import { createdSurfaceIds, keyOf, namedSurfaceIds, updatedSurfaceIds } from "./messages.ts";
import { asMessages, replay, restore, validateIn, type ValidationResult } from "./validate.ts";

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

export interface StoreApi {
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

export interface Acceptance<T extends ComponentApi> extends Reply {
  readonly created: readonly SurfaceModel<T>[];
  claimed: boolean;
}

/**
 * The store behind `<A2UIStore>`: the replies accepted so far, the surfaces they built and their subscribers, over
 * the catalog it is given (`contract` for the state alone, the render catalog under `<A2UIStore>`).
 * @param catalog - the catalog the surfaces are built with.
 */
export class AtomicStore<T extends ComponentApi = ComponentApi> {
  readonly processor: MessageProcessor<T>;
  private readonly accepted: Acceptance<T>[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly versions = new Map<string, number>();
  private readonly state = replay([]);
  private pending: Reply[] = [];
  private revision = 0;
  private snapshot = this.freshSnapshot();

  constructor(catalog: Catalog<T, FunctionApi>) {
    this.processor = new MessageProcessor<T>([catalog as Catalog<T>], undefined, {
      validationConfig: INCREMENTAL_VALIDATION,
    });
  }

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

  claim({ key, content }: Identity): Acceptance<T> | undefined {
    const exact = key.startsWith(ID_PREFIX);
    const free = this.accepted.find(
      (reply) => reply.key === key && reply.content === content && (exact || !reply.claimed),
    );
    if (free !== undefined) free.claimed = true;
    return free;
  }

  release(reply: Acceptance<T>): void {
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

  getSurface(id: string): SurfaceModel<T> | undefined {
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
