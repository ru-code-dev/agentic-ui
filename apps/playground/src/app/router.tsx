import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { toAppPath, toPageUrl } from "./base-path.ts";

const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};
window.addEventListener("popstate", notify);

/** Client-side navigation with the History API (the production server falls back to index.html). */
export function navigate(to: string): void {
  if (to === toAppPath(location.pathname)) return;
  history.pushState(null, "", toPageUrl(to));
  notify();
}

/** Like `navigate`, replacing the current entry: a redirect, which Back never returns to. */
export function replace(to: string): void {
  if (to === toAppPath(location.pathname)) return;
  history.replaceState(null, "", toPageUrl(to));
  notify();
}

/**
 * Calls `listener` with the app path after every navigation (a click, Back/Forward), synchronously, before React
 * re-renders: a store that follows the URL is up to date in the same render as the path.
 */
export function onPathname(listener: (pathname: string) => void): () => void {
  const wrapped = () => listener(toAppPath(location.pathname));
  listeners.add(wrapped);
  return () => listeners.delete(wrapped);
}

export function usePathname(): string {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => toAppPath(location.pathname),
  );
}

export function Link({
  to,
  onClick,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.button !== 0
    )
      return;
    event.preventDefault();
    navigate(to);
  };
  return <a href={toPageUrl(to)} onClick={handleClick} {...props} />;
}
