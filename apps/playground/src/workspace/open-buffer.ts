import { navigate } from "../app/router.tsx";
import { useSession } from "../state/session-store.ts";
import { useWorkspace } from "../state/workspace-store.ts";

/**
 * Shows buffer `id` (a demo id, or the scratch buffer) in the Workspace. Another buffer starts with a clean
 * session (events, errors, data models), so what the panels show always belongs to the buffer in the editor.
 */
export function openBuffer(id: string): void {
  if (useWorkspace.getState().activeId !== id) {
    useSession.getState().clearEvents();
    useSession.getState().clearPreviewErrors();
  }
  useWorkspace.getState().open(id);
  navigate("/");
}
