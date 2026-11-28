import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Guidance } from "@/lib/types";

// A guidance code chip that opens the cited guidance text, so reviewers can verify the source.
export default function GuidanceCite({ code, guidance }: { code: string; guidance: Map<string, Guidance> }) {
  const g = guidance.get(code);
  if (!g) {
    return (
      <span className="cite" title="Code not found in guidance library" data-testid={`cite-${code}`}>
        {code}
      </span>
    );
  }
  return (
    <Popover>
      <PopoverTrigger
        data-testid={`cite-${code}`}
        className="cite cursor-pointer transition-colors duration-150 hover:border-blue-300 hover:bg-blue-50"
      >
        {code}
      </PopoverTrigger>
      <PopoverContent className="w-96 max-h-80 overflow-y-auto" align="start">
        <div className="label-caps text-[10px] text-muted-foreground">
          {g.category} · v{g.version}
        </div>
        <div className="pt-1 font-heading text-sm font-semibold">{g.title}</div>
        <p className="whitespace-pre-line pt-2 text-xs leading-relaxed text-slate-700">{g.body}</p>
      </PopoverContent>
    </Popover>
  );
}
