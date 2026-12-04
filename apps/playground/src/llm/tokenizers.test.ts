// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { createQwenCounter } from "./tokenizers.ts";

const vendored = join(dirname(fileURLToPath(import.meta.url)), "../../public/tokenizers/qwen2.5");
const readJson = (file: string) => JSON.parse(readFileSync(join(vendored, file), "utf8")) as object;

/** Reference counts from the Rust implementation (npm `tokenizers` 0.23.2). */
const REFERENCES = [
  { text: "Hello, world!", qwen: 4 },
  { text: "Перевод 15 000 ₽ будет зачислен в течение минуты.", qwen: 21 },
  {
    text: '{"version":"v0.9","createSurface":{"surfaceId":"login","catalogId":"urn:example:catalog:v1"}}',
    qwen: 27,
  },
  {
    text: '<a2ui-json>[{"id":"root","component":"Text","text":"Привет"}]</a2ui-json>',
    qwen: 26,
  },
  { text: "function add(a, b) {\n  return a + b;\n}\n", qwen: 14 },
];

describe("tokenizers [PG-26]", () => {
  const qwen = createQwenCounter(readJson("tokenizer.json"), readJson("tokenizer_config.json"));

  it.each(REFERENCES)("counts Qwen tokens exactly: $text", ({ text, qwen: expected }) => {
    expect(qwen.count(text)).toBe(expected);
  });
});
