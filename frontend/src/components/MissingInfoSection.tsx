import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MessageCircleQuestion, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiPost, errorMessage } from "@/lib/api";
import type { AnswersIn, GovRequest } from "@/lib/types";
import { useIdentity } from "@/lib/role";
import { ago } from "@/lib/format";

export default function MissingInfoSection({ req }: { req: GovRequest }) {
  const identity = useIdentity();
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const questions = req.analysis?.missing_info ?? [];
  const answered = new Map(req.answers.map((a) => [a.question_id, a]));
  const open = questions.filter((q) => !answered.has(q.id));
  const canAnswer = identity?.role === "engineer" && (req.status === "needs_info" || req.status === "pending_review");

  const submit = useMutation({
    mutationFn: (body: AnswersIn) => apiPost<GovRequest>(`/requests/${req.id}/answers`, body),
    onSuccess: (data) => {
      qc.setQueryData(["request", req.id], data);
      qc.invalidateQueries({ queryKey: ["requests"] });
      setDrafts({});
      toast.success("Answers saved. Re-running the AI analysis…");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const filled = open.filter((q) => (drafts[q.id] ?? "").trim());

  if (questions.length === 0 && req.answers.length === 0) return null;

  return (
    <section data-testid="missing-info-section" className="rounded-md border border-blue-200 bg-[#EFF6FF] p-5 animate-rise">
      <div className="flex items-center gap-2">
        <MessageCircleQuestion className="size-5 text-blue-700" />
        <h3 className="font-heading text-lg font-semibold text-blue-950">Missing details that could change the recommendation</h3>
      </div>
      {!canAnswer && open.length > 0 && (
        <p className="pt-1 text-sm text-blue-900/80">
          {identity?.role === "reviewer" ? "Waiting for the engineer to respond." : "Answers can't be submitted in the current state."}
        </p>
      )}

      <ul className="space-y-3 pt-4">
        {open.map((q) => (
          <li key={q.id} className="rounded-sm border border-blue-200 bg-white p-4" data-testid={`question-${q.id}`}>
            <div className="flex items-start gap-2">
              <p className="font-medium text-slate-900">{q.question}</p>
              <span className="label-caps ml-auto shrink-0 text-[10px] text-blue-700">
                {q.asked_by === "AI" ? "AI" : `Reviewer · ${q.asked_by}`}
              </span>
            </div>
            {q.why_it_matters && <p className="pt-1 text-sm text-slate-600">Why it matters: {q.why_it_matters}</p>}
            {q.could_change && <p className="pt-0.5 text-sm text-slate-600">Could change: {q.could_change}</p>}
            {canAnswer && (
              <Textarea
                data-testid={`answer-input-${q.id}`}
                className="mt-3 bg-white"
                rows={2}
                placeholder="Your answer…"
                value={drafts[q.id] ?? ""}
                onChange={(e) => setDrafts((d) => ({ ...d, [q.id]: e.target.value }))}
              />
            )}
          </li>
        ))}
      </ul>

      {canAnswer && open.length > 0 && (
        <div className="flex items-center gap-3 pt-4">
          <Button
            data-testid="submit-answers-button"
            disabled={filled.length === 0 || submit.isPending}
            onClick={() =>
              submit.mutate({
                actor: identity!.name,
                answers: filled.map((q) => ({ question_id: q.id, answer: drafts[q.id].trim() })),
              })
            }
          >
            {submit.isPending && <Loader2 className="size-4 animate-spin" />}
            Submit {filled.length || ""} answer{filled.length === 1 ? "" : "s"} & re-analyze
          </Button>
          <span className="text-xs text-muted-foreground">You can answer some questions now and the rest later.</span>
        </div>
      )}

      {req.answers.length > 0 && (
        <div className="pt-5">
          <div className="label-caps pb-2 text-[10px] text-blue-800">Answered</div>
          <ul className="space-y-2">
            {req.answers.map((a, i) => (
              <li key={i} className="rounded-sm border border-blue-100 bg-white/70 p-3 text-sm" data-testid={`answered-${a.question_id}`}>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-slate-600">{a.question}</p>
                    <p className="pt-1 font-medium text-slate-900">{a.answer}</p>
                    <p className="pt-1 text-xs text-muted-foreground">
                      {a.answered_by} · {ago(a.answered_at)}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
