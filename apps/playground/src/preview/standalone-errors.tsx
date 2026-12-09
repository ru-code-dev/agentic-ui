export const isStandalone = (): boolean => window.parent === window && !window.opener;

export function StandaloneErrors({ messages }: { readonly messages: readonly string[] }) {
  if (messages.length === 0) return null;
  return (
    <div
      role="alert"
      data-testid="preview-error"
      style={{
        background: "#fff5f5",
        color: "#c53030",
        font: "13px/1.4 monospace",
        padding: "8px 12px",
        whiteSpace: "pre-wrap",
      }}
    >
      {messages.join("\n")}
    </div>
  );
}

/** What a lone tab opened without a share link shows until something is rendered into it. */
export function StandaloneHint({ text }: { readonly text: string }) {
  return (
    <p
      data-testid="preview-hint"
      style={{ color: "#4a5568", font: "14px/1.5 system-ui, sans-serif", margin: 0, padding: 16 }}
    >
      {text}
    </p>
  );
}
