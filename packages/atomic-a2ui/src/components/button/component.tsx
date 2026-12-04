import { Button as ChakraButton, type ButtonProps } from "@chakra-ui/react";
import type { ComponentType } from "react";
import { component, defined } from "../../contract/component.tsx";
import type { SIZES } from "../../contract/size.ts";
import { pickStyle } from "../../contract/style.ts";
import { ButtonApi } from "./schema.ts";

const COLOR = { primary: "blue", secondary: "gray", danger: "red" } as const;

const SIZE: Record<(typeof SIZES)[number], string> = {
  xxs: "xs",
  xs: "xs",
  sm: "sm",
  md: "md",
  lg: "md",
  xl: "lg",
  xxl: "lg",
};

const Chakra: ComponentType<Omit<ButtonProps, "as">> = ChakraButton;

export const Button = component(ButtonApi, ({ label, color, size, action, ...rest }) => (
  <Chakra
    {...pickStyle(rest)}
    colorScheme={COLOR[color ?? "primary"]}
    size={SIZE[size ?? "md"]}
    {...defined({ onClick: action })}
  >
    {label}
  </Chakra>
));
