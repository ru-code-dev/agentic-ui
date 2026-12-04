import { spec } from "@a2ui/web_core/catalog";
import type { ComponentApi } from "@a2ui/web_core/v0_9";
import { z } from "zod";

export type AtomicApi = ComponentApi<z.ZodObject<z.ZodRawShape, "strict">>;

export function api<Shape extends z.ZodRawShape>(
  name: string,
  shape: Shape,
  description: string,
): ComponentApi<z.ZodObject<Shape, "strict">> {
  return {
    name,
    schema: spec(z.object(shape).strict().describe(description), { mixins: ["ComponentCommon"] }),
  };
}
