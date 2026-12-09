import { Tokenizer } from "@huggingface/tokenizers";
import { publicUrl } from "../app/base-path.ts";

export interface TokenCounter {
  count(text: string): number;
}

/** The one tokenizer the LLM context page counts with: exact for the Qwen2.5 / Qwen3 family, vendored, runs offline. */
export const TOKENIZER_NAME = "Qwen2.5 / Qwen3 tokenizer";

/** Wraps a counting function with a small cache keyed by the text. */
function memoized(count: (text: string) => number): TokenCounter {
  const cache = new Map<string, number>();
  return {
    count(text) {
      const hit = cache.get(text);
      if (hit !== undefined) return hit;
      const value = count(text);
      if (cache.size > 500) cache.clear();
      cache.set(text, value);
      return value;
    },
  };
}

export function createQwenCounter(tokenizerJson: object, tokenizerConfig: object): TokenCounter {
  const tokenizer = new Tokenizer(tokenizerJson, tokenizerConfig);
  return memoized((text) => tokenizer.encode(text, { add_special_tokens: false }).ids.length);
}

let loaded: Promise<TokenCounter> | undefined;

const fetchJson = (file: string) =>
  fetch(publicUrl(`tokenizers/qwen2.5/${file}`)).then(
    (response) => response.json() as Promise<object>,
  );

/** Loads the tokenizer once (lazily: its vocabulary is 7 MB). */
export function loadCounter(): Promise<TokenCounter> {
  loaded ??= Promise.all([fetchJson("tokenizer.json"), fetchJson("tokenizer_config.json")]).then(
    ([json, config]) => createQwenCounter(json, config),
  );
  return loaded;
}
