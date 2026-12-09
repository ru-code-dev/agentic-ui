import type { CSSProperties, FC } from "react";
import type { ComponentProps } from "../../contract/component.tsx";
import type { SIZES } from "../../contract/size.ts";
import { cssOf } from "../../styles/css.ts";
import { FONT_SIZE } from "../../styles/tokens.ts";
import type schema from "./schema.ts";

const INTENT: Record<"primary" | "secondary" | "danger", CSSProperties> = {
  primary: { background: "#3182ce", color: "#ffffff" },
  secondary: { background: "#edf2f7", color: "#1a202c" },
  danger: { background: "#e53e3e", color: "#ffffff" },
};

const PADDING: Record<(typeof SIZES)[number], string> = {
  xxs: "4px 8px",
  xs: "4px 8px",
  sm: "6px 12px",
  md: "8px 16px",
  lg: "8px 16px",
  xl: "12px 24px",
  xxl: "12px 24px",
};

const BUTTON: CSSProperties = {
  border: "none",
  borderRadius: "6px",
  fontFamily: "inherit",
  fontWeight: 600,
  lineHeight: 1.2,
  cursor: "pointer",
};

const Button: FC<ComponentProps<typeof schema>> = ({ label, color, size, action, ...rest }) => (
  <button
    type="button"
    style={{
      ...BUTTON,
      ...INTENT[color ?? "primary"],
      padding: PADDING[size ?? "md"],
      fontSize: FONT_SIZE[size ?? "md"],
      ...cssOf(rest),
    }}
    onClick={action}
  >
    {label}
  </button>
);

export default Button;
