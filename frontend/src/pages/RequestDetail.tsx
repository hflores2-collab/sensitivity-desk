import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Paperclip, RefreshCw, Sparkles, Link2, AlertTriangle, Loader2, Gavel } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/Badges";
import { InfoTypesSection, RulesSection, HandlingSection } from "@/components/AnalysisSections";
import AggregationRiskCard from "@/components/AggregationRiskCard";
import MissingInfoSection from "@/components/MissingInfoSection";
import ReviewerDecisionPanel from "@/components/ReviewerDecisionPanel";
import AuditTrail from "@/components/AuditTrail";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import type { GovRequest, Guidance, ReanalyzeIn, RequestSummary } from "@/lib/types";
import { ACTION_LABEL, ago, pct, stamp } from "@/lib/format";
import { useIdentity } from "@/lib/role";
import { cn } from "@/lib/utils";

const REC_STYLE = {
  approved_environment: "border-emerald-200 bg-[#F0FDF4] text-emerald-950",
  request_more_info: "border-blue-200 bg-[#EFF6FF] text-blue-950",
  escalate_classification_review: "border-amber-200 bg-[#FFFBEB] text-amber-950",
} as const;

export default function RequestDetail() {
  const { id = "" } = useParams();
  const identity = useIdentity();
  const qc = useQueryClient();

  const { data: req, isLoading, isError } = useQuery({
    queryKey: ["request", id],
    queryFn: () => apiGet<GovRequest>(`/requests/${id}`),
    refetchInterval: (query) => (query.state.data?.status === "analyzing" ? 3000 : false),
  });
  const guidanceQ = useQuery({ queryKey: ["guidance"], queryFn: () => apiGet<Guidance[]>("/guidance") });
  const requestsQ = useQuery({ queryKey: ["requests"], queryFn: () => apiGet<RequestSummary[]>("/requests") });

  const guidance = useMemo(() => new Map((guidanceQ.data ?? []).map((g) => [g.code, g])), [guidanceQ.data]);
  const environments = (guidanceQ.data ?? []).filter((g) => g.category === "environment").map((g) => g.title);
  const relatedRefs = new Map((requestsQ.data ?? []).map((r) => [r.id, r]));

  const rerun = useMutation({
    mutationFn: (body: ReanalyzeIn) => apiPost<GovRequest>(`/requests/${id}/analyze`, body),
    onSuccess: (data) => {
      qc.setQueryData(["request", id], data);
      qc.invalidateQueries({ queryKey: ["requests"] });
      toast.success("Re-running the AI analysis…");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const back = (
    <Link to="/" data-testid="back-to-queue-link" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground">
      <ArrowLeft className="size-4" /> Request queue
    </Link>
  );

  if (isLoading) return <div className="space-y-4">{back}<div className="h-40 animate-pulse rounded-md bg-slate-200/60" /></div>;
  if (isError || !req) {
    return (
      <div className="space-y-4">
        {back}
        <div className="rounded-md border bg-card p-8 text-center text-muted-foreground" data-testid="request-not-found">
          This request couldn't be loaded. It may not exist, or the review service may be unavailable.
        </div>
      </div>
    );
  }

  const a = req.analysis;
  const rec = a?.recommendation;
  const canRerun = !!identity && req.status !== "decided" && req.status !== "analyzing";

  return (
    <div className="space-y-6">
      {back}

      {/* Header */}
      <header className="rounded-md border bg-card p-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-sm text-slate-500" data-testid="request-ref">{req.ref}</span>
          <StatusBadge status={req.status} />
          {a && <span className="cite" data-testid="classification-level">{a.classification_level}</span>}
          {canRerun && (
            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              data-testid="ai-rerun-analysis-button"
              disabled={rerun.isPending}
              onClick={() => rerun.mutate({ actor: identity!.name, role: identity!.role })}
            >
              <RefreshCw className={cn("size-3.5", rerun.isPending && "animate-spin")} /> Re-run analysis
            </Button>
          )}
        </div>
        <h1 className="pt-3 font-heading text-[30px] font-semibold leading-tight" data-testid="request-title">{req.title}</h1>
        <div className="flex flex-wrap gap-x-6 gap-y-1 pt-2 text-sm text-muted-foreground">
          <span>Submitted by <span className="text-foreground">{req.submitter_name}</span> · {ago(req.created_at)}</span>
          {req.project_code && <span>Project <span className="font-mono text-foreground">{req.project_code}</span></span>}
          <span>Requested environment: <span className="text-foreground">{req.intended_environment || "Not specified"}</span></span>
          {req.intended_use && <span>Use: <span className="text-foreground">{req.intended_use}</span></span>}
        </div>
        <p className="max-w-4xl whitespace-pre-line pt-4 leading-relaxed text-slate-700" data-testid="request-description">{req.description}</p>

        {(req.attachments.length > 0 || req.related_request_ids.length > 0) && (
          <div className="grid gap-4 border-t pt-4 mt-5 md:grid-cols-2">
            {req.attachments.length > 0 && (
              <div>
                <div className="label-caps pb-2 text-[10px] text-muted-foreground">Attachments</div>
                <ul className="space-y-1.5">
                  {req.attachments.map((f) => (
                    <li key={f.id} data-testid={`attachment-${f.filename}`}>
                      <details className="group rounded-sm border bg-slate-50 px-3 py-2 text-sm">
                        <summary className="flex cursor-pointer list-none items-center gap-2">
                          <Paperclip className="size-3.5 text-muted-foreground" />
                          <span className="truncate font-medium">{f.filename}</span>
                          <span className="ml-auto font-mono text-xs text-muted-foreground">{f.char_count.toLocaleString()} chars</span>
                        </summary>
                        <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap font-mono text-xs text-slate-600">{f.excerpt || "(no extractable text)"}</pre>
                      </details>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {req.related_request_ids.length > 0 && (
              <div>
                <div className="label-caps pb-2 text-[10px] text-muted-foreground">Related requests (checked together for aggregation)</div>
                <ul className="space-y-1.5">
                  {req.related_request_ids.map((rid) => {
                    const r = relatedRefs.get(rid);
                    return (
                      <li key={rid}>
                        <Link to={`/requests/${rid}`} data-testid={`related-link-${r?.ref ?? rid}`} className="flex items-center gap-2 rounded-sm border px-3 py-2 text-sm transition-colors duration-150 hover:border-primary">
                          <Link2 className="size-3.5 text-muted-foreground" />
                          <span className="font-mono text-xs text-slate-500">{r?.ref ?? "REQ"}</span>
                          <span className="truncate">{r?.title ?? rid}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </header>

      {req.status === "analyzing" && (
        <div className="relative overflow-hidden rounded-md border border-blue-200 bg-blue-50 p-5" data-testid="analysis-in-progress">
          <div className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-blue-200/60 to-transparent animate-scan" />
          <div className="relative flex items-center gap-3">
            <Loader2 className="size-5 animate-spin text-blue-700" />
            <div>
              <div className="font-medium text-blue-950">FedDGCAI is reviewing this request…</div>
              <div className="text-sm text-blue-900/80">Checking taxonomy, classification guidance, handling rules, and aggregation across related requests. This usually takes 20–60 seconds.</div>
            </div>
          </div>
        </div>
      )}

      {req.status === "analysis_failed" && (
        <div className="flex items-start gap-3 rounded-md border border-red-200 bg-red-50 p-5" data-testid="analysis-failed">
          <AlertTriangle className="mt-0.5 size-5 text-red-700" />
          <div>
            <div className="font-medium text-red-900">The AI analysis didn't complete</div>
            <div className="text-sm text-red-900/80">{req.analysis_error}</div>
            <div className="pt-1 text-sm text-red-900/80">Use "Re-run analysis" to try again.</div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {a ? (
            <>
              <section className="rounded-md border bg-navy p-6 text-white" data-testid="analysis-summary">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-amber-300" />
                  <span className="label-caps text-[10px] text-amber-200">AI assessment · v{a.version}</span>
                  <span className="ml-auto font-mono text-[11px] text-slate-400">{stamp(a.generated_at)}</span>
                </div>
                <p className="pt-3 text-[15px] leading-relaxed text-slate-100">{a.summary}</p>
              </section>
              <InfoTypesSection analysis={a} guidance={guidance} />
              <RulesSection analysis={a} guidance={guidance} />
              <HandlingSection analysis={a} />
              <AggregationRiskCard risks={a.aggregation_risks} />
              <MissingInfoSection req={req} />
            </>
          ) : (
            req.status !== "analyzing" && (
              <div className="rounded-md border bg-card p-8 text-center text-muted-foreground">No analysis yet.</div>
            )
          )}
        </div>

        <aside className="space-y-6 lg:col-span-4">
          <div className="space-y-6 lg:sticky lg:top-24">
            {rec && (
              <section data-testid="ai-recommendation-card" className={cn("rounded-md border p-5", REC_STYLE[rec.action])}>
                <div className="label-caps text-[10px] opacity-80">AI recommendation (advisory)</div>
                <div className="pt-1 font-heading text-xl font-semibold" data-testid="ai-recommendation-action">{ACTION_LABEL[rec.action]}</div>
                {rec.environment && (
                  <div className="pt-1 text-sm" data-testid="ai-recommendation-environment">
                    → <span className="font-medium">{rec.environment}</span>
                  </div>
                )}
                <p className="pt-3 text-sm leading-relaxed opacity-90">{rec.rationale}</p>
                <div className="flex items-center gap-2 pt-3">
                  <span className="label-caps text-[10px] opacity-70">Confidence</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/10">
                    <span className="block h-full bg-current opacity-60" style={{ width: pct(rec.confidence) }} />
                  </span>
                  <span className="font-mono text-xs">{pct(rec.confidence)}</span>
                </div>
              </section>
            )}

            {req.decision && (
              <section data-testid="final-decision-card" className="rounded-md border-2 border-navy bg-card p-5">
                <div className="flex items-center gap-2">
                  <Gavel className="size-4 text-amber-700" />
                  <span className="label-caps text-[10px] text-amber-700">Final decision</span>
                </div>
                <div className="pt-1 font-heading text-xl font-semibold" data-testid="final-decision-outcome">
                  {req.decision.outcome === "approve" ? "Approved" : req.decision.outcome === "escalate" ? "Escalated for classification review" : "AI recommendation overridden"}
                </div>
                {req.decision.final_environment && <div className="pt-1 text-sm">Environment: <span className="font-medium">{req.decision.final_environment}</span></div>}
                {req.decision.final_classification && <div className="text-sm">Classification: <span className="font-medium">{req.decision.final_classification}</span></div>}
                <p className="mt-3 border-l-2 border-amber-400 pl-3 text-sm text-slate-700" data-testid="final-decision-rationale">{req.decision.rationale}</p>
                <div className="pt-3 font-mono text-[11px] text-muted-foreground">
                  {req.decision.reviewer_name} · {stamp(req.decision.decided_at)} · {req.decision.agrees_with_ai ? "agrees with AI" : "differs from AI"}
                </div>
              </section>
            )}

            {req.status !== "decided" && a && <ReviewerDecisionPanel key={`${req.id}-${a.version}`} req={req} environments={environments} />}
            <AuditTrail events={req.audit} />
          </div>
        </aside>
      </div>
    </div>
  );
}
