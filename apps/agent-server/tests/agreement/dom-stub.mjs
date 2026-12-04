/** @a2ui/react defines a custom element at import time; in Node a bare constructor is enough for it. */
globalThis.HTMLElement ??= function HTMLElement() {};

export const importWithDom = (specifier) => import(specifier);
