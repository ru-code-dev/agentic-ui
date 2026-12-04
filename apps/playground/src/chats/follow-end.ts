import { useEffect, useRef } from "react";

/** How far (px) from the end of the scrolled history still counts as "reading the end". */
const NEAR_END_PX = 160;

/** The scroll container of `marker`: the nearest ancestor with content past its edge; null when the history does not scroll. */
function scrollerOf(marker: HTMLElement): HTMLElement | null {
  let node = marker.parentElement;
  while (node !== null && node.scrollHeight <= node.clientHeight + 1) node = node.parentElement;
  return node;
}

const distanceToEnd = (scroller: HTMLElement) =>
  scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;

/**
 * A3-18: the end marker of a chat's messages; the chat follows its end each time `growth` changes (a message or a
 * turn arrives, the busy state starts or ends) when the reader is already near the end, and stays on it while what
 * was just added settles (a surface draws after its message). Scrolling away stops following; progress polls never
 * start it.
 */
export function useFollowEnd(growth: string) {
  const end = useRef<HTMLDivElement>(null);
  const following = useRef(true);

  useEffect(() => {
    const marker = end.current;
    if (marker === null) return;
    const scroller = scrollerOf(marker);
    // The newest content is just below the end marker's previous position: measure without it.
    const added = (marker.previousElementSibling as HTMLElement | null)?.offsetHeight ?? 0;
    following.current = scroller === null || distanceToEnd(scroller) <= NEAR_END_PX + added;
    // `?.`: a DOM without scrolling (jsdom) has no scrollIntoView.
    if (following.current) marker.scrollIntoView?.({ block: "end" });
  }, [growth]);

  useEffect(() => {
    const column = end.current?.parentElement;
    if (column === null || column === undefined) return;
    const settle = new ResizeObserver(() => {
      if (following.current) end.current?.scrollIntoView?.({ block: "end" });
    });
    settle.observe(column);
    const onScroll = (event: Event) => {
      const scroller = event.target;
      if (scroller instanceof HTMLElement && scroller.contains(column))
        following.current = distanceToEnd(scroller) <= NEAR_END_PX;
    };
    document.addEventListener("scroll", onScroll, true);
    return () => {
      settle.disconnect();
      document.removeEventListener("scroll", onScroll, true);
    };
  }, [growth]);

  return end;
}
