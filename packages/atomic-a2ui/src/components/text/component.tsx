import { Text as ChakraText, type TextProps } from "@chakra-ui/react";
import type { ComponentType } from "react";
import { component } from "../../contract/component.tsx";
import { FONT_SIZE } from "../../contract/size.ts";
import { pickStyle } from "../../contract/style.ts";
import { TextApi } from "./schema.ts";

const Chakra: ComponentType<Omit<TextProps, "as">> = ChakraText;

export const Text = component(TextApi, ({ text, size, ...rest }) => (
  <Chakra m="0" {...pickStyle(rest)} fontSize={FONT_SIZE[size ?? "md"]}>
    {text}
  </Chakra>
));
