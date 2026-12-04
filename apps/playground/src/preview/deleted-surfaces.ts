/** The surfaces a reply's `deleteSurface` messages remove (a data model kept for one of them is stale). */
export function deletedSurfaces(messages: readonly unknown[]): string[] {
  return messages.flatMap((message) => {
    const id = (message as { deleteSurface?: { surfaceId?: unknown } } | null)?.deleteSurface
      ?.surfaceId;
    return typeof id === "string" ? [id] : [];
  });
}

/** The reply builds or changes UI: some message is not a `deleteSurface` (a reply of deletes only is a text answer that removed a card). */
export const carriesUi = (messages: readonly unknown[]): boolean =>
  messages.some(
    (message) => (message as { deleteSurface?: unknown } | null)?.deleteSurface === undefined,
  );
