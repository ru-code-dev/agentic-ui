import { ChakraProvider } from "@chakra-ui/react";
import type { ReactNode } from "react";

export function TestProvider({ children }: { readonly children: ReactNode }) {
  return <ChakraProvider>{children}</ChakraProvider>;
}
