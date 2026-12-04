import { Maximize } from "lucide-react";
import { IconButton } from "../components/icon-button.tsx";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select.tsx";
import { useWorkspace } from "../state/workspace-store.ts";
import { DEVICES, findDevice } from "./devices.ts";

const sizeLabel = (width: number, height: number) => (width === 0 ? "Fill" : `${width}×${height}`);

/** The device select of a preview panel header, with the size it gives (the choice is the workspace's, shared by every preview). */
export function DevicePicker() {
  const { deviceId, landscape, setDevice } = useWorkspace();
  const device = findDevice(deviceId);
  return (
    <>
      <Select value={device.id} onValueChange={(value) => setDevice(String(value))}>
        <SelectTrigger size="sm" className="h-7 w-44 min-w-28 text-[13px]" aria-label="Device">
          <SelectValue>{(value: string) => findDevice(value).label}</SelectValue>
        </SelectTrigger>
        <SelectPopup>
          {DEVICES.map((preset) => (
            <SelectItem key={preset.id} value={preset.id}>
              <span className="flex w-full items-center justify-between gap-6">
                {preset.label}
                <span className="font-mono text-[11px] text-muted-foreground">
                  {sizeLabel(preset.width, preset.height)}
                </span>
              </span>
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
      <span
        className="shrink-0 font-mono text-[11px] text-muted-foreground"
        data-testid="device-size"
      >
        {landscape && device.kind !== "fill"
          ? sizeLabel(device.height, device.width)
          : sizeLabel(device.width, device.height)}
      </span>
    </>
  );
}

/** The zoom-to-fit toggle of a preview panel header. */
export function ZoomToFit() {
  const { fitToPane, toggleFit } = useWorkspace();
  return (
    <IconButton label="Zoom to fit" onClick={toggleFit} pressed={fitToPane}>
      <Maximize />
    </IconButton>
  );
}
