import { createHighlighterCore, type HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { useEffect, useState } from "react";
import { cn } from "../lib/utils.ts";
import { useKit } from "../state/use-kit.ts";

const THEMES = { dark: "github-dark-default", light: "github-light-default" } as const;

let highlighter: Promise<HighlighterCore> | undefined;

function getHighlighter(): Promise<HighlighterCore> {
  highlighter ??= createHighlighterCore({
    themes: [
      import("@shikijs/themes/github-dark-default"),
      import("@shikijs/themes/github-light-default"),
    ],
    langs: [
      import("@shikijs/langs/json"),
      import("@shikijs/langs/tsx"),
      import("@shikijs/langs/typescript"),
      import("@shikijs/langs/markdown"),
    ],
    engine: createJavaScriptRegexEngine(),
  });
  return highlighter;
}

export type CodeLanguage = "json" | "tsx" | "typescript" | "markdown";

const WRAP = "[&_pre]:whitespace-pre-wrap [&_pre]:[overflow-wrap:anywhere]";

/** Read-only, Shiki-highlighted code (PG-22) in the theme of the kit shown. `wrap` soft-wraps long lines instead of scrolling. */
export function HighlightedCode({
  code,
  lang,
  wrap = false,
}: {
  code: string;
  lang: CodeLanguage;
  wrap?: boolean;
}) {
  const { mode } = useKit().theme;
  const [html, setHtml] = useState<string>();
  useEffect(() => {
    let current = true;
    void getHighlighter().then((instance) => {
      if (current) setHtml(instance.codeToHtml(code, { lang, theme: THEMES[mode] }));
    });
    return () => {
      current = false;
    };
  }, [code, lang, mode]);

  if (html === undefined) {
    return (
      <pre
        className={cn(
          "overflow-auto p-4 font-mono text-[12.5px] leading-relaxed text-muted-foreground",
          wrap && "whitespace-pre-wrap [overflow-wrap:anywhere]",
        )}
      >
        {code}
      </pre>
    );
  }
  return (
    <div
      data-testid="highlighted-code"
      className={cn(
        "font-mono text-[12.5px] leading-relaxed [&_pre]:p-4",
        wrap ? WRAP : "[&_pre]:min-w-max",
      )}
      // Shiki returns escaped, highlighted HTML for the given code string.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
