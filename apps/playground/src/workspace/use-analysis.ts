import type { KitSettings } from "@agentic-ui/kit-settings";
import { useEffect, useMemo, useState } from "react";
import { parseMessages, type ParseResult } from "../editor/parse-messages.ts";
import { validateSource, type SchemaIssue } from "../editor/validation.ts";

export interface Analysis {
  readonly parse: ParseResult;
  readonly issue: SchemaIssue | undefined;
  /** The text is blank: nothing was typed yet, which is not an error. */
  readonly empty: boolean;
}

const DEBOUNCE_MS = 300;

/**
 * Parses and validates the editor content with the kit's validator, debounced while typing (PG-05). Another
 * `buffer` is analysed at once (never the previous buffer's text), and always yields a new result so the
 * preview draws it again.
 */
export function useAnalysis(source: string, kit: KitSettings, buffer = ""): Analysis {
  const [settled, setSettled] = useState({ buffer, source });
  // Another buffer: React re-renders at once with the new state and drops this render's result.
  if (settled.buffer !== buffer) setSettled({ buffer, source });
  useEffect(() => {
    const timer = window.setTimeout(
      () =>
        setSettled((previous) =>
          previous.buffer === buffer && previous.source === source ? previous : { buffer, source },
        ),
      DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [buffer, source]);
  return useMemo(() => {
    const parse = parseMessages(settled.source);
    return {
      parse,
      issue: parse.ok ? validateSource(kit.validate, settled.source, parse.messages) : undefined,
      empty: settled.source.trim() === "",
    };
  }, [settled, kit]);
}
