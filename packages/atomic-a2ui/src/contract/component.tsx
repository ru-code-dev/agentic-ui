import { createComponentImplementation, type ReactComponentImplementation } from "@a2ui/react/v0_9";
import type {
  ComponentApi,
  InferredComponentApiSchemaType,
  ResolveA2uiProps,
} from "@a2ui/web_core/v0_9";
import { Fragment, type FC, type ReactNode } from "react";

type Flatten<T> = { [K in keyof T]: T[K] } & {};

type Resolved<Api extends ComponentApi> = ResolveA2uiProps<InferredComponentApiSchemaType<Api>>;

type BinderExtras = "isValid" | "validationErrors" | "validationResults" | "accessibility";

type WithoutSetters<T> = { [K in keyof T as K extends `set${string}` ? never : K]: T[K] };

type ChildRef = string | { readonly id: string; readonly basePath: string };

export type ComponentProps<Api extends ComponentApi> = Flatten<
  WithoutSetters<Omit<Resolved<Api>, "children" | BinderExtras>> & { children?: ReactNode }
>;

export const defined = <T extends object>(
  props: T,
): { [K in keyof T]?: Exclude<T[K], undefined> } =>
  Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };

const renderChild = (child: ChildRef, buildChild: (id: string, basePath?: string) => ReactNode) =>
  typeof child === "string" ? (
    <Fragment key={child}>{buildChild(child)}</Fragment>
  ) : (
    <Fragment key={`${child.id}:${child.basePath}`}>
      {buildChild(child.id, child.basePath)}
    </Fragment>
  );

export function component<Api extends ComponentApi>(
  api: Api,
  Render: FC<ComponentProps<Api>>,
): ReactComponentImplementation {
  return createComponentImplementation(api, ({ props, buildChild }) => {
    const { children, ...rest } = props as { children?: readonly ChildRef[] };
    const rendered = children?.map((child) => renderChild(child, buildChild));
    return <Render {...(rest as ComponentProps<Api>)}>{rendered}</Render>;
  });
}
