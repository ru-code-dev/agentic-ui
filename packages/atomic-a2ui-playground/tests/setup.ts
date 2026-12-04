import { cleanup } from "@testing-library/react";
import { afterEach } from "vite-plus/test";
import { failOnConsoleNoise } from "./support/console.ts";

const memory = new Map<string, string>();
const localStorageStub = {
  getItem: (key: string): string | null => memory.get(key) ?? null,
  setItem: (key: string, value: string): void => void memory.set(key, String(value)),
  removeItem: (key: string): void => void memory.delete(key),
  clear: (): void => memory.clear(),
  key: (index: number): string | null => [...memory.keys()][index] ?? null,
  get length(): number {
    return memory.size;
  },
};

Object.defineProperty(globalThis, "localStorage", { value: localStorageStub, configurable: true });
Object.defineProperty(window, "localStorage", { value: localStorageStub, configurable: true });

failOnConsoleNoise();
afterEach(cleanup);
