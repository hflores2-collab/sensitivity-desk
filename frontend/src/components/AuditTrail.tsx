import { Bot, HardHat, Scale } from "lucide-react";
import type { AuditEvent } from "@/lib/types";
import { stamp } from "@/lib/format";
import { cn } from "@/lib/utils";

const ICON = { system: Bot, engineer: HardHat, reviewer: Scale } as const;

export default function AuditTrail({ events }: { events: AuditEvent[] }) {
  const sorted = [...events].reverse();
  return (
    <section data-testid="audit-trail" className="rounded-md border bg-card p-5">
      <h3 className="font-heading text-base font-semibold">Decision record</h3>
      <p className="pt-0.5 text-xs text-muted-foreground">Every analysis, answer, and decision, with timestamps and who did it.</p>
      <ol className="relative mt-4 space-y-4 border-l border-border pl-5">
        {sorted.map((e) => {
          const Icon = ICON[e.role];
          return (
            <li key={e.id} className="relative" data-testid={`audit-event-${e.id}`}>
              <span
                className={cn(
                  "absolute -left-[31px] top-0 grid size-5 place-items-center rounded-full border bg-card",
                  e.role === "reviewer" ? "border-amber-400 text-amber-700" : e.role === "system" ? "border-blue-300 text-blue-700" : "border-slate-300 text-slate-600",
                )}
              >
                <Icon className="size-3" />
              </span>
              <div className="text-sm font-medium text-slate-900">{e.action}</div>
              <div className="font-mono text-[11px] text-muted-foreground">
                {stamp(e.at)} · {e.actor}
              </div>
              {e.detail && <p className="pt-1 text-xs leading-relaxed text-slate-600">{e.detail}</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
