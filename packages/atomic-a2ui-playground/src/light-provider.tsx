import { ChakraProvider, theme, type StorageManager } from "@chakra-ui/react";
import type { ReactNode } from "react";

const LIGHT_ONLY: StorageManager = { type: "cookie", get: () => "light", set: () => {} };
const NO_GLOBALS = { ...theme, styles: { ...theme.styles, global: {} } };

export function LightProvider({ children }: { readonly children: ReactNode }) {
  return (
    <ChakraProvider colorModeManager={LIGHT_ONLY} resetCSS={false} theme={NO_GLOBALS}>
      {children}
    </ChakraProvider>
  );
}
