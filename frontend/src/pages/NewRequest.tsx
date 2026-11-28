import { useRef, useState, type DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UploadCloud, FileText, X, Loader2, Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiGet, apiUpload, errorMessage } from "@/lib/api";
import type { GovRequest, Guidance, RequestSummary } from "@/lib/types";
import { useIdentity } from "@/lib/role";
import { cn } from "@/lib/utils";

const ACCEPT = [".pdf", ".docx", ".txt", ".csv", ".md"];
const NOT_SURE = "Not sure: let FedDGCAI recommend";

export default function NewRequest() {
  const identity = useIdentity();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [project, setProject] = useState("");
  const [env, setEnv] = useState(NOT_SURE);
  const [use, setUse] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [related, setRelated] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);

  const guidance = useQuery({ queryKey: ["guidance"], queryFn: () => apiGet<Guidance[]>("/guidance") });
  const requests = useQuery({ queryKey: ["requests"], queryFn: () => apiGet<RequestSummary[]>("/requests") });
  const envs = (guidance.data ?? []).filter((g) => g.category === "environment").map((g) => g.title);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const ok: File[] = [];
    Array.from(list).forEach((f) => {
      if (ACCEPT.some((ext) => f.name.toLowerCase().endsWith(ext))) ok.push(f);
      else toast.error(`${f.name}: only PDF, DOCX, TXT, or CSV files are supported`);
    });
    setFiles((cur) => [...cur, ...ok.filter((f) => !cur.some((c) => c.name === f.name))]);
  };

  const submit = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.append("title", title.trim());
      form.append("description", description.trim());
      form.append("submitter_name", identity?.name ?? "Unknown");
      form.append("project_code", project.trim());
      form.append("intended_environment", env === NOT_SURE ? "" : env);
      form.append("intended_use", use.trim());
      form.append("related_request_ids", related.join(","));
      files.forEach((f) => form.append("files", f));
      return apiUpload<GovRequest>("/requests", form);
    },
    onSuccess: (req) => {
      qc.invalidateQueries({ queryKey: ["requests"] });
      toast.success(`${req.ref} submitted. AI review in progress.`);
      navigate(`/requests/${req.id}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const valid = title.trim().length >= 3 && description.trim().length >= 10 && !!identity;
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  };

  return (
    <div>
      <div className="pb-6">
        <div className="label-caps text-[10px] text-muted-foreground">New governance request</div>
        <h1 className="font-heading text-[34px] font-semibold leading-tight">Submit data for review</h1>
        <p className="max-w-2xl pt-1 text-muted-foreground">
          Describe what you want to do with the data and attach the files. FedDGCAI checks them against the guidance library, flags aggregation risks, and asks for anything it's missing.
        </p>
      </div>

      <form
        className="grid gap-6 lg:grid-cols-12"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) submit.mutate();
        }}
      >
        <div className="space-y-5 rounded-md border bg-card p-6 lg:col-span-7">
          <div className="space-y-1.5">
            <Label htmlFor="title">Request title</Label>
            <Input id="title" data-testid="request-title-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Share test telemetry with university partner" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="description">What do you need to do with this information?</Label>
            <Textarea
              id="description"
              data-testid="request-description-input"
              rows={6}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain the data, who needs it, where it will go, and why."
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="project">Project code</Label>
              <Input id="project" data-testid="request-project-input" value={project} onChange={(e) => setProject(e.target.value)} placeholder="e.g. KESTREL" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="use">Intended use</Label>
              <Input id="use" data-testid="request-use-input" value={use} onChange={(e) => setUse(e.target.value)} placeholder="e.g. External collaboration" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Requested environment</Label>
            <Select value={env} onValueChange={(v: string) => setEnv(v)}>
              <SelectTrigger className="w-full" data-testid="request-environment-select">
                <SelectValue>{(v: unknown) => (v as string) || NOT_SURE}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {[NOT_SURE, ...envs].map((e) => (
                  <SelectItem key={e} value={e}>{e}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-md border bg-card p-6">
            <Label>Attachments</Label>
            <div
              data-testid="attachment-dropzone"
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => fileInput.current?.click()}
              className={cn(
                "mt-2 flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed px-4 py-8 text-center transition-colors duration-150",
                dragging ? "border-primary bg-accent" : "border-slate-300 hover:border-slate-400",
              )}
            >
              <UploadCloud className="size-6 text-muted-foreground" />
              <p className="pt-2 text-sm font-medium">Drop files or click to browse</p>
              <p className="text-xs text-muted-foreground">PDF, DOCX, TXT, CSV · up to 15 MB each</p>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept={ACCEPT.join(",")}
                className="hidden"
                data-testid="attachment-file-input"
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
            {files.length > 0 && (
              <ul className="space-y-1.5 pt-3">
                {files.map((f) => (
                  <li key={f.name} className="flex items-center gap-2 rounded-sm border bg-slate-50 px-3 py-2 text-sm" data-testid={`attachment-item-${f.name}`}>
                    <FileText className="size-4 text-muted-foreground" />
                    <span className="truncate">{f.name}</span>
                    <span className="ml-auto font-mono text-xs text-muted-foreground">{(f.size / 1024).toFixed(1)} KB</span>
                    <button type="button" aria-label={`Remove ${f.name}`} data-testid={`attachment-remove-${f.name}`} onClick={() => setFiles((c) => c.filter((x) => x.name !== f.name))}>
                      <X className="size-4 text-muted-foreground hover:text-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-md border bg-card p-6">
            <div className="flex items-center gap-2">
              <Link2 className="size-4 text-muted-foreground" />
              <Label>Related requests</Label>
            </div>
            <p className="pt-1 text-xs text-muted-foreground">Link earlier requests about the same project so they're checked together for aggregation risk.</p>
            <ul className="max-h-56 space-y-1 overflow-y-auto pt-3">
              {(requests.data ?? []).map((r) => (
                <li key={r.id}>
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-sm px-2 py-1.5 text-sm transition-colors duration-150 hover:bg-slate-50">
                    <Checkbox
                      data-testid={`related-checkbox-${r.ref}`}
                      checked={related.includes(r.id)}
                      onCheckedChange={(c: boolean) => setRelated((cur) => (c ? [...cur, r.id] : cur.filter((x) => x !== r.id)))}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="font-mono text-xs text-slate-500">{r.ref}</span> {r.title}
                    </span>
                  </label>
                </li>
              ))}
              {requests.isError && <li className="text-xs text-muted-foreground">Couldn't load existing requests.</li>}
            </ul>
          </div>

          <Button type="submit" data-testid="submit-request-button" disabled={!valid || submit.isPending} className="h-11 w-full text-[15px]">
            {submit.isPending && <Loader2 className="size-4 animate-spin" />}
            Submit for AI review
          </Button>
        </div>
      </form>
    </div>
  );
}
