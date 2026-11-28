import { useState } from "react";
import { HardHat, Scale } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setIdentity, useIdentity, type AppRole } from "@/lib/role";
import { cn } from "@/lib/utils";

const ROLES: { id: AppRole; title: string; blurb: string; icon: typeof HardHat }[] = [
  { id: "engineer", title: "Engineer", blurb: "Submit requests, answer open questions, re-run analysis.", icon: HardHat },
  { id: "reviewer", title: "Authorized Reviewer", blurb: "Make final decisions, record rationale, edit guidance.", icon: Scale },
];

export default function RolePickerDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const identity = useIdentity();
  const [role, setRole] = useState<AppRole>(identity?.role ?? "engineer");
  const [name, setName] = useState(identity?.name ?? "");

  const save = () => {
    if (!name.trim()) return;
    setIdentity({ role, name: name.trim() });
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && identity && onClose()}>
      <DialogContent className="sm:max-w-lg" showCloseButton={!!identity} data-testid="role-picker-dialog">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">Who's reviewing today?</DialogTitle>
          <DialogDescription>
            Pick your role and enter your name. Your name is recorded against every action in the audit trail.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 pt-2">
          {ROLES.map(({ id, title, blurb, icon: Icon }) => (
            <button
              key={id}
              type="button"
              data-testid={`role-option-${id}`}
              onClick={() => setRole(id)}
              className={cn(
                "rounded-md border p-4 text-left transition-colors duration-150",
                role === id ? "border-primary bg-accent" : "border-border hover:border-slate-400",
              )}
            >
              <Icon className={cn("mb-3 size-5", role === id ? "text-primary" : "text-muted-foreground")} />
              <div className="font-heading text-[15px] font-semibold">{title}</div>
              <p className="pt-1 text-xs leading-relaxed text-muted-foreground">{blurb}</p>
            </button>
          ))}
        </div>

        <div className="space-y-1.5 pt-2">
          <Label htmlFor="identity-name">Your name</Label>
          <Input
            id="identity-name"
            data-testid="role-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
            placeholder={role === "reviewer" ? "e.g. Marcus Vance" : "e.g. Sarah Chen"}
          />
        </div>

        <Button data-testid="role-confirm-button" onClick={save} disabled={!name.trim()} className="mt-2 h-10">
          Continue as {role === "reviewer" ? "Reviewer" : "Engineer"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
