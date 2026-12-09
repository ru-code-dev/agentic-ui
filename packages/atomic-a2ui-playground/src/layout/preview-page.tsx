import type { KitPreviewPageProps } from "@agentic-ui/kit-settings";
import { LightProvider } from "../light-provider.tsx";
import "../fonts/nunito.css";

const CSS = `
html, body { margin: 0; padding: 0; }
body { font-family: "Nunito", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
`;

/** The whole `/preview` page inside the device frame: page CSS, provider, the surface stack around the result. */
export function PreviewPage({ children }: KitPreviewPageProps) {
  return (
    <LightProvider>
      <style>{CSS}</style>
      <div
        data-testid="preview-root"
        style={{ display: "flex", flexDirection: "column", gap: 16, padding: 16 }}
      >
        {children}
      </div>
    </LightProvider>
  );
}
