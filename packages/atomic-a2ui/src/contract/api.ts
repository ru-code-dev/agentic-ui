import { spec } from "@a2ui/web_core/catalog";
import type { ComponentApi } from "@a2ui/web_core/v0_9";
import { z } from "zod";
import { styleGroups } from "./style.ts";

export type AtomicSchema = z.ZodObject<z.ZodRawShape, "strict">;

export type AtomicApi = ComponentApi<AtomicSchema>;

export function schema<Shape extends z.ZodRawShape>(
  shape: Shape,
  description: string,
): z.ZodObject<Shape, "strict"> {
  return spec(z.object(shape).strict().describe(description), {
    mixins: ["ComponentCommon", ...styleGroups(shape)],
  });
}
