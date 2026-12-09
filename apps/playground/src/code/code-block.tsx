import { CopyButton } from "../components/copy-button.tsx";
import { HighlightedCode, type CodeLanguage } from "./highlight.tsx";

interface CodeBlockProps {
  readonly code: string;
  readonly lang: CodeLanguage;
  readonly title?: string;
}

/** Read-only, Shiki-highlighted code with a copy button. */
export function CodeBlock({ code, lang, title }: CodeBlockProps) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border bg-panel">
      <div className="flex h-9 shrink-0 items-center justify-between border-b px-3">
        <span className="truncate font-mono text-[11px] text-muted-foreground uppercase tracking-wide">
          {title ?? lang}
        </span>
        <CopyButton text={code} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <HighlightedCode code={code} lang={lang} />
      </div>
    </div>
  );
}
