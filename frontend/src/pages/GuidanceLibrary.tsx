import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Pencil, Trash2, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiDelete, apiGet, apiPost, apiPut, errorMessage } from "@/lib/api";
import type { Guidance, GuidanceCategory, GuidanceIn } from "@/lib/types";
import { useIdentity } from "@/lib/role";
import { ago } from "@/lib/format";
import { cn } from "@/lib/utils";

const CATS: { id: "all" | GuidanceCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "taxonomy", label: "Data Taxonomy" },
  { id: "classification", label: "Classification Guidance" },
  { id: "handling", label: "Handling Requirements" },
  { id: "environment", label: "Approved Environments" },
];
const CAT_LABEL: Record<GuidanceCategory, string> = {
  taxonomy: "Data Taxonomy",
  classification: "Classification Guidance",
  handling: "Handling Requirements",
  environment: "Approved Environments",
};

type Draft = Omit<GuidanceIn, "updated_by">;
const EMPTY: Draft = { code: "", title: "", category: "taxonomy", body: "" };

export default function GuidanceLibrary() {
  const identity = useIdentity();
  const isReviewer = identity?.role === "reviewer";
  const qc = useQueryClient();
  const [cat, setCat] = useState<"all" | GuidanceCategory>("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Guidance | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);

  const { data, isLoading, isError } = useQuery({ queryKey: ["guidance"], queryFn: () => apiGet<Guidance[]>("/guidance") });
  const items = (isError ? [] : (data ?? [])).filter(
    (g) => (cat === "all" || g.category === cat) && (!q || `${g.code} ${g.title} ${g.body}`.toLowerCase().includes(q.toLowerCase())),
  );

  const save = useMutation({
    mutationFn: () => {
      const body: GuidanceIn = { ...draft, updated_by: identity?.name ?? "Reviewer" };
      return editing ? apiPut<Guidance>(`/guidance/${editing.id}`, body) : apiPost<Guidance>("/guidance", body);
    },
    onSuccess: (g) => {
      qc.invalidateQueries({ queryKey: ["guidance"] });
      toast.success(`${g.code} saved (v${g.version})`);
      setOpen(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (g: Guidance) => apiDelete(`/guidance/${g.id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["guidance"] });
      toast.success("Guidance removed");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const openEditor = (g: Guidance | null) => {
    setEditing(g);
    setDraft(g ? { code: g.code, title: g.title, category: g.category, body: g.body } : EMPTY);
    setOpen(true);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <aside className="lg:col-span-3">
        <div className="label-caps text-[10px] text-muted-foreground">Reference</div>
        <h1 className="font-heading text-[30px] font-semibold leading-tight">Guidance library</h1>
        <p className="pt-2 text-sm leading-relaxed text-muted-foreground">
          The taxonomy, classification guidance, handling requirements, and approved environments that FedDGCAI cites in every analysis. Changes apply to the next analysis that runs.
        </p>
        {isReviewer ? (
          <Button className="mt-5 w-full" data-testid="guidance-add-button" onClick={() => openEditor(null)}>
            <Plus className="size-4" /> Add guidance
          </Button>
        ) : (
          <div className="mt-5 flex items-center gap-2 rounded-sm border bg-card px-3 py-2 text-xs text-muted-foreground" data-testid="guidance-readonly-note">
            <Lock className="size-3.5" /> Switch to Reviewer to edit
          </div>
        )}
        <nav className="mt-6 space-y-0.5">
          {CATS.map((c) => (
            <button
              key={c.id}
              type="button"
              data-testid={`guidance-filter-${c.id}`}
              onClick={() => setCat(c.id)}
              className={cn(
                "flex w-full items-center rounded-sm px-3 py-2 text-left text-sm transition-colors duration-150",
                cat === c.id ? "bg-navy text-white" : "text-slate-700 hover:bg-slate-100",
              )}
            >
              {c.label}
              <span className="ml-auto font-mono text-xs opacity-70">
                {(data ?? []).filter((g) => c.id === "all" || g.category === c.id).length}
              </span>
            </button>
          ))}
        </nav>
      </aside>

      <section className="lg:col-span-9">
        <div className="relative max-w-md">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input data-testid="guidance-search-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search codes, titles, clauses…" className="bg-card pl-8" />
        </div>
        <div className="space-y-3 pt-5">
          {isLoading && <div className="h-32 animate-pulse rounded-md bg-slate-200/60" />}
          {!isLoading && items.length === 0 && (
            <div className="rounded-md border bg-card p-8 text-center text-sm text-muted-foreground" data-testid="guidance-empty">
              {isError ? "Couldn't load the guidance library." : "No guidance matches."}
            </div>
          )}
          {items.map((g, i) => (
            <article key={g.id} className="rounded-md border bg-card p-5 animate-rise" style={{ animationDelay: `${i * 25}ms` }} data-testid={`guidance-item-${g.code}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="cite">{g.code}</span>
                <h3 className="font-heading text-base font-semibold">{g.title}</h3>
                <span className="label-caps text-[10px] text-muted-foreground">{CAT_LABEL[g.category]}</span>
                {isReviewer && (
                  <span className="ml-auto flex gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label="Edit" data-testid={`guidance-edit-${g.code}`} onClick={() => openEditor(g)}>
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Delete"
                      data-testid={`guidance-delete-${g.code}`}
                      onClick={() => window.confirm(`Delete ${g.code}? Future analyses will no longer cite it.`) && remove.mutate(g)}
                    >
                      <Trash2 className="size-3.5 text-red-600" />
                    </Button>
                  </span>
                )}
              </div>
              <p className="whitespace-pre-line pt-3 text-sm leading-relaxed text-slate-700">{g.body}</p>
              <div className="pt-3 font-mono text-[11px] text-muted-foreground">
                v{g.version} · updated {ago(g.updated_at)} by {g.updated_by}
              </div>
            </article>
          ))}
        </div>
      </section>

      <Dialog open={open} onOpenChange={(o) => setOpen(o)}>
        <DialogContent className="sm:max-w-2xl" data-testid="guidance-editor-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading">{editing ? `Edit ${editing.code}` : "Add guidance"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="g-code">Code</Label>
              <Input id="g-code" data-testid="guidance-code-input" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} placeholder="HND-005" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Category</Label>
              <Select value={draft.category} onValueChange={(v: string) => setDraft({ ...draft, category: v as GuidanceCategory })}>
                <SelectTrigger className="w-full" data-testid="guidance-category-select">
                  <SelectValue>{(v: unknown) => CAT_LABEL[v as GuidanceCategory]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(CAT_LABEL) as GuidanceCategory[]).map((c) => (
                    <SelectItem key={c} value={c}>{CAT_LABEL[c]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-title">Title</Label>
            <Input id="g-title" data-testid="guidance-title-input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-body">Guidance text</Label>
            <Textarea id="g-body" data-testid="guidance-body-input" rows={10} className="font-mono text-xs" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} placeholder="Use § clause numbers so the AI can cite specific sections." />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} data-testid="guidance-cancel-button">Cancel</Button>
            <Button
              data-testid="guidance-save-button"
              disabled={!draft.code.trim() || !draft.title.trim() || !draft.body.trim() || save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending && <Loader2 className="size-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
