import { Text as ChakraText, type TextProps } from "@chakra-ui/react";
import type { ComponentType } from "react";
import { component } from "../../contract/component.tsx";
import { FONT_SIZE } from "../../contract/size.ts";
import { pickStyle } from "../../contract/style.ts";
import { CaptionApi } from "./schema.ts";

const Chakra: ComponentType<Omit<TextProps, "as">> = ChakraText;

export const Caption = component(CaptionApi, ({ text, size, ...rest }) => (
  <Chakra m="0" {...pickStyle(rest)} color="gray.500" fontSize={FONT_SIZE[size ?? "xs"]}>
    {text}
  </Chakra>
));
