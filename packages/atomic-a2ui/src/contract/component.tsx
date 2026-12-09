import { createComponentImplementation, type ReactComponentImplementation } from "@a2ui/react/v0_9";
import type {
  ChildList,
  ComponentApi,
  ResolveA2uiProp,
  ResolvedChildRef,
} from "@a2ui/web_core/v0_9";
import { Fragment, type FC, type ReactNode } from "react";
import type { z } from "zod";
import type { AtomicSchema } from "./api.ts";

type Flatten<T> = { [K in keyof T]: T[K] } & {};

type ChildRef = string | { readonly id: string; readonly basePath: string };

type IsChildList<T> = [NonNullable<T>] extends [ChildList]
  ? [ChildList] extends [NonNullable<T>]
    ? true
    : false
  : false;

type HasStringIndex<T> = string extends keyof NonNullable<T> ? true : false;

type ResolveProp<T> =
  IsChildList<T> extends true
    ? (string | ResolvedChildRef)[] | Extract<T, undefined>
    : [NonNullable<T>] extends [ChildList]
      ? T
      : HasStringIndex<T> extends true
        ? T
        : ResolveA2uiProp<T>;

type OwnProps<Schema extends AtomicSchema> = {
  [K in keyof z.infer<Schema> as K extends "children" ? never : K]: ResolveProp<z.infer<Schema>[K]>;
};

type WithChildren<Schema extends AtomicSchema> = "children" extends keyof z.infer<Schema>
  ? { children?: ReactNode }
  : {};

export type ComponentProps<Schema extends AtomicSchema> = Flatten<
  OwnProps<Schema> & WithChildren<Schema>
>;

const renderChild = (child: ChildRef, buildChild: (id: string, basePath?: string) => ReactNode) =>
  typeof child === "string" ? (
    <Fragment key={child}>{buildChild(child)}</Fragment>
  ) : (
    <Fragment key={`${child.id}:${child.basePath}`}>
      {buildChild(child.id, child.basePath)}
    </Fragment>
  );

export function component<Schema extends AtomicSchema>(
  api: ComponentApi<Schema>,
  Render: FC<ComponentProps<Schema>>,
): ReactComponentImplementation {
  const Rendered = Render as FC<ComponentProps<Schema> & { children?: ReactNode }>;
  return createComponentImplementation(api, ({ props, buildChild }) => {
    const { children, ...rest } = props as { children?: readonly ChildRef[] };
    const rendered = children?.map((child) => renderChild(child, buildChild));
    return <Rendered {...(rest as ComponentProps<Schema>)}>{rendered}</Rendered>;
  });
}
