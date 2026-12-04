/** The count after a tab's label (a grey pill, red for errors); nothing for 0. The one style of every page. */
export function TabCount({ value, tone = "muted" }: { value: number; tone?: "muted" | "error" }) {
  if (value === 0) return null;
  return (
    <span
      data-testid="tab-count"
      className={
        tone === "error"
          ? "ml-1.5 rounded-full bg-destructive/15 px-1.5 font-mono text-[10.5px] text-destructive-foreground tabular-nums"
          : "ml-1.5 rounded-full bg-foreground/[0.07] px-1.5 font-mono text-[10.5px] text-muted-foreground tabular-nums"
      }
    >
      {value}
    </span>
  );
}
