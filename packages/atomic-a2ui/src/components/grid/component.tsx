import { SimpleGrid, type SimpleGridProps } from "@chakra-ui/react";
import type { ComponentType } from "react";
import { component, defined } from "../../contract/component.tsx";
import { pickStyle } from "../../contract/style.ts";
import { GridApi } from "./schema.ts";

const Chakra: ComponentType<Omit<SimpleGridProps, "as">> = SimpleGrid;

export const Grid = component(GridApi, ({ columns, children, ...rest }) => (
  <Chakra {...pickStyle(rest)} {...defined({ columns })}>
    {children}
  </Chakra>
));
