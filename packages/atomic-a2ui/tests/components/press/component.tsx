import type { FC } from "react";
import type { ComponentProps } from "../../../src/contract/component.tsx";
import type schema from "./schema.ts";

const Press: FC<ComponentProps<typeof schema>> = ({ label, tone, size, action, ...rest }) => (
  <button
    type="button"
    data-size={size}
    data-style={JSON.stringify(rest)}
    style={{ fontWeight: tone === "loud" ? 700 : 400 }}
    onClick={action}
  >
    {label}
  </button>
);

export default Press;
