import type { KitPropDoc } from "@agentic-ui/kit-settings";
import { RichText } from "../components/rich-text.tsx";
import { Badge } from "../components/ui/badge.tsx";

/** Badge colour per prop kind: interactive kinds stand out. */
const KIND_VARIANT = { "two-way": "info", trigger: "info", action: "warning" } as const;

/** A component's props with kind, type, accepted values and description: the schema. */
export function PropsTable({ props }: { props: readonly KitPropDoc[] }) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <table className="w-full text-left text-[12.5px]" data-testid="props-table">
        <thead className="bg-foreground/[0.02] text-[11px] text-muted-foreground uppercase tracking-wider">
          <tr className="border-b">
            <th className="px-3 py-2 font-medium">Prop</th>
            <th className="px-3 py-2 font-medium">Type</th>
            <th className="px-3 py-2 font-medium">Description</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {props.map((prop) => (
            <tr key={prop.name} className="align-top">
              <td className="px-3 py-2 font-mono">
                <span className="text-foreground">{prop.name}</span>
                {prop.required ? <span className="ml-1 text-destructive-foreground">*</span> : null}
                {prop.kind === undefined ? null : (
                  <Badge
                    variant={KIND_VARIANT[prop.kind as keyof typeof KIND_VARIANT] ?? "outline"}
                    className="ml-1.5"
                    data-testid="prop-kind"
                  >
                    {prop.kind}
                  </Badge>
                )}
              </td>
              <td className="px-3 py-2 font-mono text-[11.5px] text-muted-foreground">
                {prop.type}
                {prop.values === "" ? null : (
                  <div className="mt-0.5 max-w-56 whitespace-normal text-[11px] text-muted-foreground/80">
                    {prop.values}
                  </div>
                )}
              </td>
              <td className="px-3 py-2 text-muted-foreground">
                <RichText text={prop.description} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
