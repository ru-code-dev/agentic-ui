import { describe, expect, it } from "vite-plus/test";
import { plural, type PluralForms } from "./plural.ts";

const REQUESTS: PluralForms = ["запрос", "запроса", "запросов"];

describe("plural [FX-05]", () => {
  it("picks the Russian form: 1 запрос, 2–4 запроса, 5+ запросов, and 11–14 and 111–114 take the last", () => {
    expect(
      [0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111, 112, 114, 121].map((n) =>
        plural(n, REQUESTS),
      ),
    ).toEqual([
      "0 запросов",
      "1 запрос",
      "2 запроса",
      "4 запроса",
      "5 запросов",
      "11 запросов",
      "12 запросов",
      "14 запросов",
      "21 запрос",
      "22 запроса",
      "25 запросов",
      "101 запрос",
      "111 запросов",
      "112 запросов",
      "114 запросов",
      "121 запрос",
    ]);
  });
});
