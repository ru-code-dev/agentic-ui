import { toPageUrl } from "../app/base-path.ts";
import { kitById } from "../state/kit.ts";
import { readPersistedKit } from "../state/workspace-store.ts";

/** The URL of a `/preview` document opened in a new tab: the link carries the kit, so it works in any browser. */
export const previewUrl = (kitId: string) =>
  `${toPageUrl("/preview")}?kit=${encodeURIComponent(kitId)}`;

/** The kit a `/preview` document renders with: the one its URL names, else the one the playground shows (the device iframe). */
export const previewKit = () =>
  kitById(new URLSearchParams(location.search).get("kit") ?? readPersistedKit());
