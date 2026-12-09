import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { toAppPath } from "./app/base-path.ts";

const container = document.getElementById("root");
if (container === null) throw new Error("#root is missing from index.html");
const root = createRoot(container);

const appPath = toAppPath(location.pathname);
if (appPath === "/preview" || appPath.startsWith("/preview/")) {
  // The preview document belongs to the kit's layout file: no playground styles, no dark-shell class.
  document.documentElement.classList.remove("dark");
  const { PreviewPage } = await import("./preview/preview-page.tsx");
  root.render(
    <StrictMode>
      <PreviewPage />
    </StrictMode>,
  );
} else {
  // Apply the kit's theme before the first render, so a dark kit never flashes light (or the reverse).
  const { readPersistedKit } = await import("./state/workspace-store.ts");
  const { kitById } = await import("./state/kit.ts");
  if (kitById(readPersistedKit()).theme.mode === "dark")
    document.documentElement.classList.add("dark");
  // Chats saved under another contract version are cleared before any page restores one (LR-04).
  await (await import("./chats/outdated-chats.ts")).clearOutdatedChats();
  // The Workspace's active buffer follows the URL (a demo's URL, a reload, Back/Forward).
  (await import("./workspace/buffer-route.ts")).installBufferRoute(appPath);
  const { App } = await import("./app/app.tsx");
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
