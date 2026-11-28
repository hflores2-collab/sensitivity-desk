import { Cpu, MapPin, CalendarClock, Fingerprint, Network, ShieldAlert } from "lucide-react";
import type { AggregationRisk, RiskCategory } from "@/lib/types";
import { SeverityBadge } from "@/components/Badges";

const ICONS: Record<RiskCategory, typeof Cpu> = {
  capability: Cpu,
  location: MapPin,
  schedule: CalendarClock,
  identity: Fingerprint,
  other: Network,
};

export default function AggregationRiskCard({ risks }: { risks: AggregationRisk[] }) {
  if (risks.length === 0) {
    return (
      <section data-testid="aggregation-risk-card" className="rounded-md border border-dashed bg-card p-5">
        <div className="flex items-center gap-2">
          <ShieldAlert className="size-4 text-emerald-600" />
          <h3 className="font-heading text-base font-semibold">Aggregation risk</h3>
        </div>
        <p className="pt-2 text-sm text-muted-foreground" data-testid="aggregation-none">
          No combined-sensitivity risks found across the attachments or related requests.
        </p>
      </section>
    );
  }
  return (
    <section data-testid="aggregation-risk-card" className="rounded-md border border-red-200 bg-[#FEF2F2] p-5 animate-rise">
      <div className="flex items-center gap-2">
        <ShieldAlert className="size-5 text-red-600" />
        <h3 className="font-heading text-lg font-semibold text-red-950">Aggregation risk</h3>
        <span className="label-caps ml-auto text-[10px] text-red-800" data-testid="aggregation-count">
          {risks.length} connection{risks.length > 1 ? "s" : ""} flagged
        </span>
      </div>
      <p className="pt-1 text-sm text-red-900/80">
        These items look routine on their own but reveal more when they're combined. Review the full picture.
      </p>
      <ul className="space-y-3 pt-4">
        {risks.map((r) => {
          const Icon = ICONS[r.category] ?? Network;
          return (
            <li key={r.id} className="rounded-sm border border-red-200 bg-white/80 p-4" data-testid={`aggregation-risk-${r.id}`}>
              <div className="flex flex-wrap items-center gap-2">
                <Icon className="size-4 text-red-600" />
                <span className="label-caps text-[10px] text-red-800">{r.category}</span>
                <span className="font-medium text-slate-900">{r.title}</span>
                <span className="ml-auto">
                  <SeverityBadge severity={r.severity} testid={`aggregation-severity-${r.id}`} />
                </span>
              </div>
              <p className="pt-2 text-sm text-slate-700">{r.description}</p>
              <div className="flex flex-wrap items-center gap-1.5 pt-3">
                <span className="label-caps pr-1 text-[10px] text-slate-500">Combined sources</span>
                {r.sources.map((s, i) => (
                  <span key={s} className="flex items-center gap-1.5">
                    {i > 0 && <span className="text-red-400">+</span>}
                    <span className="rounded-sm border border-red-200 bg-red-50 px-2 py-0.5 font-mono text-xs text-red-900">{s}</span>
                  </span>
                ))}
              </div>
              {r.mitigation && (
                <p className="mt-3 border-t border-red-100 pt-2 text-sm text-slate-700">
                  <span className="font-medium text-slate-900">Mitigation: </span>
                  {r.mitigation}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
