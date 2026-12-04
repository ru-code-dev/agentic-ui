/** A chat as the browser keeps it (IndexedDB), under the page it belongs to: `scope` = `<kit>/<page>`. */
export interface SavedChat<T = unknown> {
  readonly id: string;
  readonly scope: string;
  /** The first user message, shortened. */
  readonly title: string;
  readonly createdAt: number;
  readonly updatedAt: number;
  /** The kit's contract version when the chat was saved (a chat of another contract is cleared, see `removeOutdated`). */
  readonly contractVersion: string;
  readonly data: T;
}

export const DB_NAME = "agentic-ui-playground-chats";
const CHATS = "chats";
const CURRENT = "current";
const TITLE_CHARS = 60;

export const chatScope = (kit: string, page: string) => `${kit}/${page}`;

/** The kit a scope belongs to. */
const kitOf = (scope: string) => scope.slice(0, scope.indexOf("/"));

/** The list title of a chat: its first user message on one line, shortened. */
export const chatTitle = (text: string) => {
  const line = text.trim().replace(/\s+/g, " ");
  return line.length > TITLE_CHARS ? `${line.slice(0, TITLE_CHARS - 1)}…` : line;
};

const failed = (source: { readonly error: DOMException | null }, what: string) =>
  source.error ?? new Error(`IndexedDB ${what} failed`);

interface Current {
  readonly scope: string;
  readonly id: string;
}

const settle = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => reject(failed(request, "request")));
  });

const done = (transaction: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    transaction.addEventListener("complete", () => resolve());
    transaction.addEventListener("error", () => reject(failed(transaction, "transaction")));
    transaction.addEventListener("abort", () => reject(failed(transaction, "transaction")));
  });

/** One connection per operation (opened and closed around it): nothing to keep in sync with the browser. */
const open = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.addEventListener("upgradeneeded", () => {
      request.result.createObjectStore(CHATS, { keyPath: "id" }).createIndex("scope", "scope");
      request.result.createObjectStore(CURRENT, { keyPath: "scope" });
    });
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => reject(failed(request, "open")));
  });

async function withDb<T>(use: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await open();
  try {
    return await use(db);
  } finally {
    db.close();
  }
}

const listeners = new Set<(scope: string) => void>();
const changed = (scope: string) => {
  for (const listener of listeners) listener(scope);
};

/** The browser's chats, per page: the list, the current one, save, delete. Every write notifies `subscribe`. */
export const chatStore = {
  async list(scope: string): Promise<SavedChat[]> {
    const chats = await withDb((db) =>
      settle<SavedChat[]>(db.transaction(CHATS).objectStore(CHATS).index("scope").getAll(scope)),
    );
    return chats.toSorted((a, b) => b.updatedAt - a.updatedAt);
  },
  get(id: string): Promise<SavedChat | undefined> {
    return withDb((db) =>
      settle<SavedChat | undefined>(db.transaction(CHATS).objectStore(CHATS).get(id)),
    );
  },
  async save(chat: SavedChat): Promise<void> {
    await withDb((db) => {
      const transaction = db.transaction([CHATS, CURRENT], "readwrite");
      transaction.objectStore(CHATS).put(chat);
      transaction.objectStore(CURRENT).put({ scope: chat.scope, id: chat.id });
      return done(transaction);
    });
    changed(chat.scope);
  },
  async remove(scope: string, id: string): Promise<void> {
    await withDb((db) => {
      const transaction = db.transaction([CHATS, CURRENT], "readwrite");
      transaction.objectStore(CHATS).delete(id);
      const current = transaction.objectStore(CURRENT);
      const shown = current.get(scope);
      shown.addEventListener("success", () => {
        if (shown.result?.id === id) current.delete(scope);
      });
      return done(transaction);
    });
    changed(scope);
  },
  /**
   * Deletes every chat of a kit in `versions` (kit id → its contract version now) that was saved under another
   * version (or under none: chats of a build that did not record it), and the pointers to them; the deleted chats.
   * Chats of kits that are not in `versions` stay.
   */
  async removeOutdated(versions: Readonly<Record<string, string>>): Promise<readonly SavedChat[]> {
    const removed = await withDb(async (db) => {
      const transaction = db.transaction([CHATS, CURRENT], "readwrite");
      const chats = transaction.objectStore(CHATS);
      const current = transaction.objectStore(CURRENT);
      const outdated = (await settle<SavedChat[]>(chats.getAll())).filter((chat) => {
        const version = versions[kitOf(chat.scope)];
        return version !== undefined && chat.contractVersion !== version;
      });
      const gone = new Set(outdated.map((chat) => chat.id));
      for (const id of gone) chats.delete(id);
      for (const row of await settle<Current[]>(current.getAll()))
        if (gone.has(row.id)) current.delete(row.scope);
      await done(transaction);
      return outdated;
    });
    for (const scope of new Set(removed.map((chat) => chat.scope))) changed(scope);
    return removed;
  },
  /** The id of the chat the page shows (undefined: a new one). */
  async current(scope: string): Promise<string | undefined> {
    const row = await withDb((db) =>
      settle<Current | undefined>(db.transaction(CURRENT).objectStore(CURRENT).get(scope)),
    );
    return row?.id;
  },
  async setCurrent(scope: string, id: string | undefined): Promise<void> {
    await withDb((db) => {
      const transaction = db.transaction(CURRENT, "readwrite");
      if (id === undefined) transaction.objectStore(CURRENT).delete(scope);
      else transaction.objectStore(CURRENT).put({ scope, id });
      return done(transaction);
    });
    changed(scope);
  },
  subscribe(listener: (scope: string) => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
