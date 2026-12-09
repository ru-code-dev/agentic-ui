const missing = (name: string): boolean => !(name in globalThis);

const define = (name: string, value: unknown): void => {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
};

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const node = () => ({
  style: {},
  addEventListener(): void {},
  removeEventListener(): void {},
  setAttribute(): void {},
  appendChild(): void {},
  removeChild(): void {},
});

if (missing("ResizeObserver")) define("ResizeObserver", ResizeObserverStub);
if (missing("window")) define("window", globalThis);
if (missing("addEventListener")) define("addEventListener", () => {});
if (missing("removeEventListener")) define("removeEventListener", () => {});
if (missing("document"))
  define("document", {
    ...node(),
    body: node(),
    head: node(),
    documentElement: node(),
    createElement: node,
  });
