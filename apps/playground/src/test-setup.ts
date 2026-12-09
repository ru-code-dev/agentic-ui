import { cleanup } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach } from "vite-plus/test";

// jsdom has no ResizeObserver; components that measure themselves only need it to exist.
class NoopResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver ??= NoopResizeObserver;

// jsdom has no Web Animations: the scroll area (Agent page, host chat) asks its viewport for running animations.
// Node-environment suites have no DOM at all.
if (typeof Element !== "undefined") Element.prototype.getAnimations ??= () => [];

// jsdom has no PointerEvent: the checkbox (LLM context page) builds one when it is clicked.
if (typeof window !== "undefined")
  window.PointerEvent ??= class extends MouseEvent {} as typeof PointerEvent;

// Mock localStorage for Zustand persist middleware (workspace-store uses it).
let store: Record<string, string> = {};
globalThis.localStorage = {
  getItem: (key: string) => store[key] ?? null,
  setItem: (key: string, value: string) => {
    store[key] = value;
  },
  removeItem: (key: string) => {
    delete store[key];
  },
  clear: () => {
    store = {};
  },
  key: (index: number) => Object.keys(store)[index] ?? null,
  get length() {
    return Object.keys(store).length;
  },
};

// jsdom has no IndexedDB (the saved chats): a fresh fake one per test.
beforeEach(() => {
  store = {};
  globalThis.indexedDB = new IDBFactory();
});

// Testing Library registers its automatic cleanup only with test globals, which this suite does not use.
afterEach(cleanup);
