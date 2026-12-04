import { useEffect, useState } from "react";
import { loadCounter, type TokenCounter } from "./tokenizers.ts";

/** The tokenizer, loaded lazily; undefined while it loads. */
export function useCounter(): TokenCounter | undefined {
  const [counter, setCounter] = useState<TokenCounter>();
  useEffect(() => {
    let current = true;
    void loadCounter().then((loaded) => {
      if (current) setCounter(loaded);
    });
    return () => {
      current = false;
    };
  }, []);
  return counter;
}
