import type { ReactNode } from "react";

export function LightProvider({ children }: { readonly children: ReactNode }) {
  return <>{children}</>;
}
