import { Heading, type HeadingProps } from "@chakra-ui/react";
import type { ComponentType } from "react";
import { component } from "../../contract/component.tsx";
import { FONT_SIZE } from "../../contract/size.ts";
import { pickStyle } from "../../contract/style.ts";
import { TitleApi } from "./schema.ts";

const Chakra: ComponentType<Omit<HeadingProps, "as">> = Heading;

export const Title = component(TitleApi, ({ text, size, ...rest }) => (
  <Chakra m="0" {...pickStyle(rest)} fontSize={FONT_SIZE[size ?? "xl"]}>
    {text}
  </Chakra>
));
