import { useState, type ReactNode } from "react";
import { NavLink, Link } from "react-router-dom";
import { ShieldCheck, Inbox, FilePlus2, BookOpenText, UserRound, ArrowLeftRight } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { useIdentity } from "@/lib/role";
import RolePickerDialog from "@/components/RolePickerDialog";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Request Queue", icon: Inbox, testid: "nav-queue-link", end: true },
  { to: "/requests/new", label: "Submit Request", icon: FilePlus2, testid: "nav-submit-link", end: false },
  { to: "/guidance", label: "Guidance Library", icon: BookOpenText, testid: "nav-guidance-link", end: false },
];

export default function AppShell({ children }: { children: ReactNode }) {
  const identity = useIdentity();
  const [switching, setSwitching] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-sidebar-border bg-navy text-white">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-8 px-6">
          <Link to="/" className="flex items-center gap-2.5" data-testid="brand-home-link">
            <span className="grid size-8 place-items-center rounded-sm border border-amber-400/60 bg-amber-500/10">
              <ShieldCheck className="size-4.5 text-amber-300" strokeWidth={2.2} />
            </span>
            <span className="leading-none">
              <span className="block font-heading text-[17px] font-semibold tracking-tight">FedDGCAI</span>
              <span className="label-caps block pt-0.5 text-[9px] text-slate-400">Data Governance Review</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map(({ to, label, icon: Icon, testid, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                data-testid={testid}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-2 rounded-sm px-3 py-2 text-sm transition-colors duration-150",
                    isActive ? "bg-navy-2 text-white" : "text-slate-300 hover:bg-navy-2/60 hover:text-white",
                  )
                }
              >
                <Icon className="size-4" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            {identity && (
              <span
                data-testid="active-role-badge"
                className={cn(
                  "label-caps rounded-sm border px-2 py-1 text-[10px]",
                  identity.role === "reviewer"
                    ? "border-amber-400/50 bg-amber-400/10 text-amber-200"
                    : "border-sky-400/40 bg-sky-400/10 text-sky-200",
                )}
              >
                {identity.role === "reviewer" ? "Authorized Reviewer" : "Engineer Mode"}
              </span>
            )}
            <button
              type="button"
              data-testid="role-picker-toggle"
              onClick={() => setSwitching(true)}
              className="flex items-center gap-2 rounded-sm border border-sidebar-border px-3 py-1.5 text-sm text-slate-200 transition-colors duration-150 hover:border-slate-400 hover:text-white"
            >
              <UserRound className="size-4" />
              <span data-testid="current-user-name">{identity?.name ?? "Choose role"}</span>
              <ArrowLeftRight className="size-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-6 py-8">{children}</main>

      <RolePickerDialog open={!identity || switching} onClose={() => setSwitching(false)} />
      <Toaster richColors />
    </div>
  );
}
