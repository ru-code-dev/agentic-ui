import type { KitSettings } from "@agentic-ui/kit-settings";
import { parseMessages, type SourceError } from "./parse-messages.ts";
import { validateSource } from "./validation.ts";

export const parseIssue = (source: string): SourceError | undefined => {
  const parse = parseMessages(source);
  return parse.ok ? undefined : parse.error;
};

/** The editor's lint: nothing for a blank text (an empty buffer is not an error), else the parse or schema error. */
export const schemaIssue =
  (validate: KitSettings["validate"]) =>
  (source: string): SourceError | undefined => {
    if (source.trim() === "") return undefined;
    const parse = parseMessages(source);
    return parse.ok ? validateSource(validate, source, parse.messages) : parse.error;
  };
