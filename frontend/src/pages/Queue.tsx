import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search, ShieldAlert, Paperclip, MessageCircleQuestion } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge, SeverityBadge } from "@/components/Badges";
import { apiGet } from "@/lib/api";
import type { RecommendationAction, RequestStatus, RequestSummary } from "@/lib/types";
import { ACTION_LABEL, ago } from "@/lib/format";
import { useIdentity } from "@/lib/role";
import { cn } from "@/lib/utils";

const FILTERS: { id: "all" | RequestStatus; label: string }[] = [
  { id: "all", label: "All" },
  { id: "analyzing", label: "Analyzing" },
  { id: "needs_info", label: "Needs Info" },
  { id: "pending_review", label: "Pending Review" },
  { id: "decided", label: "Decided" },
];

export default function Queue() {
  const identity = useIdentity();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<"all" | RequestStatus>("all");
  const [q, setQ] = useState("");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["requests"],
    queryFn: () => apiGet<RequestSummary[]>("/requests"),
    refetchInterval: (query) => (query.state.data?.some((r) => r.status === "analyzing") ? 4000 : false),
  });
  const rows = isError ? [] : (data ?? []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length };
    rows.forEach((r) => (c[r.status] = (c[r.status] ?? 0) + 1));
    return c;
  }, [rows]);
  const flagged = rows.filter((r) => r.aggregation_count > 0 && r.status !== "decided").length;

  const visible = rows.filter(
    (r) =>
      (filter === "all" || r.status === filter) &&
      (!q || `${r.ref} ${r.title} ${r.project_code} ${r.submitter_name}`.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <aside className="space-y-6 lg:col-span-4 xl:col-span-3">
        <div className="relative overflow-hidden rounded-md bg-navy p-6 text-white grid-paper">
          <div className="label-caps text-[10px] text-amber-300">
            {identity?.role === "reviewer" ? "Authorized reviewer" : "Engineer workspace"}
          </div>
          <h1 className="pt-2 font-heading text-[28px] font-semibold leading-tight" data-testid="queue-greeting">
            {identity ? `Welcome, ${identity.name.split(" ")[0]}.` : "Welcome."}
          </h1>
          <p className="pt-2 text-sm leading-relaxed text-slate-300">
            For each request we answer three questions: what the information is, what rules apply, and where it can be stored, accessed, or shared.
          </p>
          <Link
            to="/requests/new"
            data-testid="queue-new-request-button"
            className={cn(buttonVariants({ size: "lg" }), "mt-5 bg-amber-500 text-navy hover:bg-amber-400")}
          >
            <Plus className="size-4" /> Submit a request
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border">
          {[
            { k: "pending_review", label: "Pending review", tone: "text-amber-700" },
            { k: "needs_info", label: "Needs info", tone: "text-sky-800" },
            { k: "analyzing", label: "Analyzing", tone: "text-blue-700" },
            { k: "decided", label: "Decided", tone: "text-emerald-700" },
          ].map(({ k, label, tone }) => (
            <div key={k} className="bg-card p-4" data-testid={`metric-${k}`}>
              <div className={cn("font-heading text-3xl font-semibold", tone)}>{counts[k] ?? 0}</div>
              <div className="label-caps pt-1 text-[10px] text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>

        <div className="flex items-start gap-3 rounded-md border border-red-200 bg-[#FEF2F2] p-4" data-testid="metric-aggregation">
          <ShieldAlert className="mt-0.5 size-5 text-red-600" />
          <div>
            <div className="font-heading text-2xl font-semibold text-red-900">{flagged}</div>
            <div className="text-sm text-red-900/80">open request{flagged === 1 ? "" : "s"} with aggregation risk flags</div>
          </div>
        </div>
      </aside>

      <section className="lg:col-span-8 xl:col-span-9">
        <div className="flex flex-wrap items-end gap-4 pb-4">
          <div>
            <div className="label-caps text-[10px] text-muted-foreground">Governance requests</div>
            <h2 className="font-heading text-[28px] font-semibold">Request queue</h2>
          </div>
          <div className="relative ml-auto w-full max-w-xs">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              data-testid="queue-search-input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search ref, title, project…"
              className="bg-card pl-8"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1 border-b border-border">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              data-testid={`queue-filter-${f.id}`}
              onClick={() => setFilter(f.id)}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm transition-colors duration-150",
                filter === f.id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
              <span className="ml-1.5 font-mono text-xs text-muted-foreground">{counts[f.id] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-md border bg-card">
          <Table data-testid="request-queue-table">
            <TableHeader>
              <TableRow>
                <TableHead className="w-28">Ref</TableHead>
                <TableHead>Request</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Classification</TableHead>
                <TableHead>AI recommendation</TableHead>
                <TableHead className="text-right">Signals</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">Loading requests…</TableCell>
                </TableRow>
              )}
              {!isLoading && visible.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground" data-testid="queue-empty">
                    {isError ? "Couldn't reach the review service. Try again shortly." : "No requests match this view."}
                  </TableCell>
                </TableRow>
              )}
              {visible.map((r, i) => (
                <TableRow
                  key={r.id}
                  data-testid={`queue-row-${r.ref}`}
                  onClick={() => navigate(`/requests/${r.id}`)}
                  className="cursor-pointer animate-rise transition-colors duration-150 hover:bg-slate-50"
                  style={{ animationDelay: `${i * 30}ms` }}
                >
                  <TableCell className="font-mono text-xs text-slate-600">{r.ref}</TableCell>
                  <TableCell className="max-w-[340px]">
                    <div className="truncate font-medium text-slate-900">{r.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {r.submitter_name} · {r.project_code || "No project"} · {ago(r.created_at)}
                    </div>
                  </TableCell>
                  <TableCell><StatusBadge status={r.status} testid={`queue-status-${r.ref}`} /></TableCell>
                  <TableCell className="text-sm">{r.classification_level ?? <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell className="text-sm text-slate-700">
                    {r.recommendation_action ? ACTION_LABEL[r.recommendation_action as RecommendationAction] : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-2.5 text-xs text-muted-foreground">
                      {r.max_severity && (
                        <span className="flex items-center gap-1" title="Aggregation risks">
                          <ShieldAlert className="size-3.5 text-red-600" />
                          <SeverityBadge severity={r.max_severity} />
                        </span>
                      )}
                      {r.open_questions > 0 && (
                        <span className="flex items-center gap-1" title="Open questions">
                          <MessageCircleQuestion className="size-3.5 text-blue-600" />
                          {r.open_questions}
                        </span>
                      )}
                      <span className="flex items-center gap-1" title="Attachments">
                        <Paperclip className="size-3.5" />
                        {r.attachment_count}
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
