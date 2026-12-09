import { Braces, ExternalLink, RefreshCw, RotateCw, TriangleAlert } from "lucide-react";
import { IconButton } from "../components/icon-button.tsx";
import { HeaderBadge, PaneHeader } from "../components/pane-header.tsx";
import { parseMessages } from "../editor/parse-messages.ts";
import { encodeMessagesHash } from "../preview/hash.ts";
import { previewUrl } from "../preview/preview-url.ts";
import { isEdited, sourceOf } from "../state/buffers.ts";
import { useSession } from "../state/session-store.ts";
import { useKit } from "../state/use-kit.ts";
import { useWorkspace } from "../state/workspace-store.ts";
import { previewPath } from "./buffer-route.ts";
import { DeviceFrame } from "./device-frame.tsx";
import { DevicePicker, ZoomToFit } from "./device-controls.tsx";
import { findDevice } from "./devices.ts";
import { EmptyHint } from "./panels/empty-hint.tsx";
import type { Analysis } from "./use-analysis.ts";

interface PreviewPaneProps {
  readonly analysis: Analysis;
  readonly onForceRender: () => void;
}

/** Right pane: device preview of `/preview` with presets, rotation and zoom-to-fit (PG-05..07, PG-23). */
export function PreviewPane({ analysis, onForceRender }: PreviewPaneProps) {
  const { deviceId, landscape, fitToPane, toggleLandscape } = useWorkspace();
  const errorCount = useSession((state) => state.previewErrors.length);
  const validRender = useSession((state) => state.validRender);
  const otherBuild = useSession((state) => state.otherBuild);
  const device = findDevice(deviceId);
  const kit = useKit();
  // A demo as it is opens by its own URL; edited or scratch content travels in the hash, as it is now, not the debounced analysis.
  const openInNewTab = async () => {
    const { buffers, activeId } = useWorkspace.getState();
    const own = previewPath(kit, activeId);
    if (own !== undefined && !isEdited(kit, buffers, activeId)) {
      window.open(previewUrl(kit.id, own), "_blank");
      return;
    }
    const current = parseMessages(sourceOf(buffers, activeId));
    const messages = current.ok
      ? current.messages
      : analysis.parse.ok
        ? analysis.parse.messages
        : [];
    window.open(`${previewUrl(kit.id)}#${await encodeMessagesHash(messages)}`, "_blank");
  };
  return (
    <div className="flex h-full min-w-0 flex-col bg-background">
      <PaneHeader
        actions={
          <>
            <IconButton label="Rotate" onClick={toggleLandscape} pressed={landscape}>
              <RotateCw />
            </IconButton>
            <ZoomToFit />
            <IconButton label="Re-render" shortcut="⌘↵" onClick={onForceRender}>
              <RefreshCw />
            </IconButton>
            <IconButton label="Open in new tab" onClick={() => void openInNewTab()}>
              <ExternalLink />
            </IconButton>
          </>
        }
      >
        <DevicePicker />
        {analysis.parse.ok || analysis.empty ? null : (
          <HeaderBadge variant="warning" data-testid="stale-preview" icon={<TriangleAlert />}>
            {validRender ? "Showing last valid render" : "Nothing to render yet"}
          </HeaderBadge>
        )}
        {otherBuild === undefined ? null : (
          <HeaderBadge
            variant="warning"
            data-testid="stale-preview-tab"
            title={`build ${otherBuild}`}
            icon={<TriangleAlert />}
          >
            Stale preview tab — reload it
          </HeaderBadge>
        )}
        {errorCount > 0 ? (
          <HeaderBadge
            variant="error"
            title={`${errorCount} preview ${errorCount === 1 ? "error" : "errors"}`}
          >
            {errorCount} preview {errorCount === 1 ? "error" : "errors"}
          </HeaderBadge>
        ) : null}
      </PaneHeader>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <DeviceFrame
          device={device}
          landscape={landscape && device.kind !== "fill"}
          fit={fitToPane}
        />
        {analysis.parse.ok || validRender ? null : (
          <div className="absolute inset-0 bg-background/80 backdrop-blur-sm">
            {analysis.empty ? (
              <EmptyHint
                icon={Braces}
                title="Nothing to render yet"
                hint="Type A2UI messages in the editor, or pick an example in the menu."
              />
            ) : (
              <EmptyHint
                icon={Braces}
                title="The JSON does not parse"
                hint="Fix the error shown in the editor, or reset the buffer to its original, to render the preview."
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
