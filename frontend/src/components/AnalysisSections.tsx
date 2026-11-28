import { Database, KeyRound, Share2, Ban, Tags, Gavel, MapPinned } from "lucide-react";
import type { Analysis, Guidance } from "@/lib/types";
import { pct } from "@/lib/format";
import GuidanceCite from "@/components/GuidanceCite";

function QuestionHeader({ n, title, icon: Icon }: { n: number; title: string; icon: typeof Tags }) {
  return (
    <div className="flex items-center gap-3 border-b border-border pb-3">
      <span className="grid size-7 place-items-center rounded-sm bg-navy font-mono text-xs text-white">{n}</span>
      <h3 className="font-heading text-lg font-semibold">{title}</h3>
      <Icon className="ml-auto size-4 text-muted-foreground" />
    </div>
  );
}

export function InfoTypesSection({ analysis, guidance }: { analysis: Analysis; guidance: Map<string, Guidance> }) {
  return (
    <section data-testid="q1-info-types" className="rounded-md border bg-card p-5 animate-rise">
      <QuestionHeader n={1} title="What kind of information is this?" icon={Tags} />
      {analysis.info_types.length === 0 && <p className="pt-4 text-sm text-muted-foreground">No sensitive information types identified.</p>}
      <ul className="divide-y divide-border">
        {analysis.info_types.map((t, i) => (
          <li key={i} className="py-4" data-testid={`info-type-${i}`}>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-medium">{t.label}</span>
              <span className="label-caps text-[10px] text-muted-foreground">{t.category}</span>
              <span className="ml-auto flex items-center gap-2">
                <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
                  <span className="block h-full bg-primary" style={{ width: pct(t.confidence) }} />
                </span>
                <span className="font-mono text-xs text-muted-foreground">{pct(t.confidence)}</span>
              </span>
            </div>
            {t.description && <p className="pt-1 text-sm text-slate-600">{t.description}</p>}
            {t.evidence && (
              <blockquote className="mt-2 border-l-2 border-amber-400 bg-amber-50/60 px-3 py-1.5 font-mono text-xs text-slate-700">
                “{t.evidence}” <span className="text-muted-foreground">— {t.source}</span>
              </blockquote>
            )}
            {t.guidance_codes.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2">
                {t.guidance_codes.map((c) => (
                  <GuidanceCite key={c} code={c} guidance={guidance} />
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RulesSection({ analysis, guidance }: { analysis: Analysis; guidance: Map<string, Guidance> }) {
  return (
    <section data-testid="q2-rules" className="rounded-md border bg-card p-5 animate-rise">
      <QuestionHeader n={2} title="What rules apply?" icon={Gavel} />
      <ul className="space-y-3 pt-4">
        {analysis.rules.map((r, i) => (
          <li key={i} className="rounded-sm border border-border bg-slate-50/60 p-3" data-testid={`rule-citation-${i}`}>
            <div className="flex flex-wrap items-center gap-2">
              <GuidanceCite code={r.guidance_code} guidance={guidance} />
              {r.clause && <span className="font-mono text-xs text-slate-500">{r.clause}</span>}
              <span className="text-xs text-muted-foreground">{r.guidance_title}</span>
            </div>
            <p className="pt-2 text-sm font-medium text-slate-800">{r.requirement}</p>
            {r.applies_because && <p className="pt-1 text-sm text-slate-600">Applies because: {r.applies_because}</p>}
          </li>
        ))}
        {analysis.rules.length === 0 && <li className="text-sm text-muted-foreground">No rules cited.</li>}
      </ul>
    </section>
  );
}

const HANDLING = [
  { key: "storage", label: "Storage", icon: Database },
  { key: "access", label: "Access", icon: KeyRound },
  { key: "sharing", label: "Sharing", icon: Share2 },
] as const;

export function HandlingSection({ analysis }: { analysis: Analysis }) {
  const h = analysis.handling;
  return (
    <section data-testid="q3-handling" className="rounded-md border bg-card p-5 animate-rise">
      <QuestionHeader n={3} title="Where can it be stored, accessed, or shared?" icon={MapPinned} />
      <div className="grid gap-px overflow-hidden rounded-sm border bg-border pt-0 md:grid-cols-3 mt-4">
        {HANDLING.map(({ key, label, icon: Icon }) => (
          <div key={key} className="bg-card p-4" data-testid={`handling-${key}`}>
            <div className="flex items-center gap-2 pb-2">
              <Icon className="size-4 text-primary" />
              <span className="label-caps text-slate-600">{label}</span>
            </div>
            <ul className="space-y-1.5 text-sm text-slate-700">
              {h[key].map((s, i) => (
                <li key={i} className="leading-snug">{s}</li>
              ))}
              {h[key].length === 0 && <li className="text-muted-foreground">—</li>}
            </ul>
          </div>
        ))}
      </div>
      {h.prohibited.length > 0 && (
        <div className="mt-3 rounded-sm border border-red-200 bg-red-50 p-3" data-testid="handling-prohibited">
          <div className="flex items-center gap-2 pb-1.5">
            <Ban className="size-4 text-red-700" />
            <span className="label-caps text-red-800">Prohibited</span>
          </div>
          <ul className="space-y-1 text-sm text-red-900">
            {h.prohibited.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
