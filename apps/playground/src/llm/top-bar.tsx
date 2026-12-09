import { Download } from "lucide-react";
import { CopyButton } from "../components/copy-button.tsx";
import { Button } from "../components/ui/button.tsx";
import { Spinner } from "../components/ui/spinner.tsx";
import { downloadText } from "../lib/download.ts";
import { cn } from "../lib/utils.ts";
import { OUTPUTS, type FinalOutput, type Output } from "./final-output.ts";
import { TOKENIZER_NAME } from "./tokenizers.ts";

/**
 * The page's header: the output switch, the live token count of the assembled output, Copy all and Download. The
 * count and the Download button have a fixed width (seven digits; the longest file name), so no control moves and no text re-wraps while it changes.
 */
export function TopBar({
  kitLabel,
  output,
  onOutput,
  final,
  tokens,
}: {
  kitLabel: string;
  output: Output;
  onOutput: (output: Output) => void;
  final: FinalOutput;
  tokens: number | undefined;
}) {
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b px-6 py-3">
      <div className="flex min-w-64 flex-1 flex-col">
        <h1 className="font-semibold text-xl tracking-tight">LLM context</h1>
        <p className="text-[12.5px] text-muted-foreground">
          Choose what the model receives for {kitLabel}. Copy only: the server keeps its own prompt.
        </p>
      </div>
      <div role="radiogroup" aria-label="Output" className="flex rounded-md border p-0.5">
        {OUTPUTS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={output === option.id}
            onClick={() => onOutput(option.id)}
            className={cn(
              "rounded px-2.5 py-1 text-[12.5px] transition-colors",
              output === option.id
                ? "bg-foreground/[0.09] text-foreground"
                : "text-muted-foreground",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="flex items-baseline gap-1.5" data-testid="token-count">
        <span className="inline-block w-[7ch] text-right font-semibold text-lg tabular-nums">
          {tokens === undefined ? <Spinner className="size-4" /> : tokens.toLocaleString("en-US")}
        </span>
        <span className="text-[12px] text-muted-foreground">tokens · {TOKENIZER_NAME}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <CopyButton text={final.text} label="Copy all">
          Copy all
        </CopyButton>
        <Button
          variant="outline"
          size="xs"
          className="w-48"
          aria-label={`Download ${final.file}`}
          onClick={() => downloadText(final.file, final.text, final.mime)}
        >
          <Download />
          Download {final.file}
        </Button>
      </div>
    </header>
  );
}
