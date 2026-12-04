import { Flex as ChakraFlex, type FlexProps } from "@chakra-ui/react";
import type { ComponentType } from "react";
import { component, defined } from "../../contract/component.tsx";
import { pickStyle } from "../../contract/style.ts";
import { FlexApi } from "./schema.ts";

const Chakra: ComponentType<Omit<FlexProps, "as">> = ChakraFlex;

export const Flex = component(FlexApi, ({ direction, align, justify, children, ...rest }) => (
  <Chakra {...pickStyle(rest)} {...defined({ direction, align, justify })}>
    {children}
  </Chakra>
));
