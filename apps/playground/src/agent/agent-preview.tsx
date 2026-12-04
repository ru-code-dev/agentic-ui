import { MessagesSquare, TriangleAlert } from "lucide-react";
import { PaneHeader } from "../components/pane-header.tsx";
import { useSurfaces } from "../preview/use-surfaces.ts";
import { DeviceFrame } from "../workspace/device-frame.tsx";
import { DevicePicker, ZoomToFit } from "../workspace/device-controls.tsx";
import { findDevice } from "../workspace/devices.ts";
import { EmptyHint } from "../workspace/panels/empty-hint.tsx";
import { useWorkspace } from "../state/workspace-store.ts";
import type { AgentLog } from "./agent-chat.ts";
import type { UseChat } from "./use-chat.ts";

/**
 * The agent's surfaces in the same device frame as the Workspace preview (the `/preview` document of the kit, fed by
 * `useAgentPreview`), under a header with the device select and zoom to fit. What the surfaces report (actions,
 * errors) comes back through the channel; the errors are shown here, never inside the frame (A3-13).
 */
export function AgentPreview({ chat, log }: { chat: UseChat; log: AgentLog }) {
  const { deviceId, landscape, fitToPane } = useWorkspace();
  const device = findDevice(deviceId);
  const errors = log.useLog((current) => current.runtimeErrors);
  const surfaces = useSurfaces(chat.surfaces.processor);
  return (
    <div className="flex h-full min-w-0 flex-col bg-background" data-testid="agent-preview">
      <PaneHeader actions={<ZoomToFit />}>
        <DevicePicker />
      </PaneHeader>
      {errors.length === 0 ? null : (
        <div
          role="alert"
          data-testid="agent-preview-errors"
          className="flex items-center gap-2 border-b bg-destructive/10 px-3 py-1.5 text-[12px] text-destructive-foreground"
        >
          <TriangleAlert className="size-3.5" />
          {errors.join("; ")}
        </div>
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <DeviceFrame
          device={device}
          landscape={landscape && device.kind !== "fill"}
          fit={fitToPane}
        />
        {surfaces.length > 0 ? null : (
          <div className="absolute inset-0 bg-background">
            <EmptyHint
              icon={MessagesSquare}
              title="Здесь появится интерфейс"
              hint="Вставьте данные слева, напишите, что показать, и отправьте: агент вернёт проверенный интерфейс."
            />
          </div>
        )}
      </div>
    </div>
  );
}
