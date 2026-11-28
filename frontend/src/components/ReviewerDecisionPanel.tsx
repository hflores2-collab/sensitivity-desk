import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ArrowUpRight, PenLine, MessageCircleQuestion, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiPost, errorMessage } from "@/lib/api";
import type { DecisionIn, DecisionOutcome, GovRequest } from "@/lib/types";
import { useIdentity } from "@/lib/role";
import { cn } from "@/lib/utils";

const OUTCOMES: { id: DecisionOutcome; label: string; icon: typeof CheckCircle2 }[] = [
  { id: "approve", label: "Approve", icon: CheckCircle2 },
  { id: "override", label: "Override", icon: PenLine },
  { id: "request_info", label: "Request info", icon: MessageCircleQuestion },
  { id: "escalate", label: "Escalate", icon: ArrowUpRight },
];

export default function ReviewerDecisionPanel({ req, environments }: { req: GovRequest; environments: string[] }) {
  const identity = useIdentity();
  const qc = useQueryClient();
  const rec = req.analysis?.recommendation;
  const defaultOutcome: DecisionOutcome =
    rec?.action === "escalate_classification_review" ? "escalate" : rec?.action === "request_more_info" ? "request_info" : "approve";
  const [outcome, setOutcome] = useState<DecisionOutcome>(defaultOutcome);
  const [env, setEnv] = useState<string>(rec?.environment && environments.includes(rec.environment) ? rec.environment : "");
  const [classification, setClassification] = useState(rec?.classification ?? "");
  const [rationale, setRationale] = useState("");
  const [question, setQuestion] = useState("");

  const decide = useMutation({
    mutationFn: (body: DecisionIn) => apiPost<GovRequest>(`/requests/${req.id}/decision`, body),
    onSuccess: (data) => {
      qc.setQueryData(["request", req.id], data);
      qc.invalidateQueries({ queryKey: ["requests"] });
      setRationale("");
      setQuestion("");
      toast.success(outcome === "request_info" ? "Question sent to the engineer" : "Decision recorded in the audit trail");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (identity?.role !== "reviewer") {
    return (
      <section className="rounded-md border bg-card p-5" data-testid="decision-locked">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Lock className="size-4" /> Only an authorized reviewer can make the final decision.
        </div>
      </section>
    );
  }
  if (req.status === "analyzing") return null;

  const needsEnv = outcome === "approve" || outcome === "override";
  const valid =
    rationale.trim().length >= 10 &&
    (outcome !== "request_info" || question.trim().length >= 5) &&
    (outcome !== "approve" || !!env);

  return (
    <section data-testid="reviewer-decision-panel" className="rounded-md border-2 border-navy bg-card p-5">
      <div className="label-caps text-[10px] text-amber-700">Authorized reviewer</div>
      <h3 className="pt-1 font-heading text-lg font-semibold">Final decision</h3>
      <p className="pt-1 text-sm text-muted-foreground">The AI recommendation is advisory. Your decision and rationale go on the record.</p>

      <div className="grid grid-cols-2 gap-2 pt-4">
        {OUTCOMES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            data-testid={`decision-option-${id}`}
            onClick={() => setOutcome(id)}
            className={cn(
              "flex items-center gap-2 rounded-sm border px-3 py-2 text-sm transition-colors duration-150",
              outcome === id ? "border-navy bg-navy text-white" : "border-border hover:border-slate-400",
            )}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </div>

      <div className="space-y-3 pt-4">
        {needsEnv && (
          <div className="space-y-1.5">
            <Label>Approved environment {outcome === "override" && <span className="text-muted-foreground">(optional)</span>}</Label>
            <Select value={env} onValueChange={(v: string) => setEnv(v)}>
              <SelectTrigger className="w-full" data-testid="decision-environment-select">
                <SelectValue>{(v: unknown) => (v as string) || "Choose environment"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {environments.map((e) => (
                  <SelectItem key={e} value={e} data-testid={`decision-env-option-${e}`}>
                    {e}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {outcome === "override" && (
          <div className="space-y-1.5">
            <Label htmlFor="final-classification">Final classification</Label>
            <Input
              id="final-classification"
              data-testid="decision-classification-input"
              value={classification}
              onChange={(e) => setClassification(e.target.value)}
            />
          </div>
        )}
        {outcome === "request_info" && (
          <div className="space-y-1.5">
            <Label htmlFor="follow-up">Question for the engineer</Label>
            <Textarea
              id="follow-up"
              data-testid="decision-followup-input"
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Who at the vendor will receive this data?"
            />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="rationale">Rationale (required)</Label>
          <Textarea
            id="rationale"
            data-testid="decision-rationale-input"
            rows={3}
            value={rationale}
            onChange={(e) => setRationale(e.target.value)}
            placeholder="Why are you making this decision? Reference the guidance where possible."
          />
        </div>
        <Button
          data-testid="decision-submit-button"
          className="h-10 w-full"
          disabled={!valid || decide.isPending}
          onClick={() =>
            decide.mutate({
              outcome,
              final_environment: needsEnv ? env || null : null,
              final_classification: classification,
              rationale: rationale.trim(),
              reviewer_name: identity.name,
              follow_up_question: outcome === "request_info" ? question.trim() : null,
            })
          }
        >
          {decide.isPending && <Loader2 className="size-4 animate-spin" />}
          {outcome === "request_info" ? "Send question" : "Record decision"}
        </Button>
      </div>
    </section>
  );
}
