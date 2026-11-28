import type { RequestStatus, Severity } from "@/lib/types";
import { SEVERITY_STYLE, STATUS_LABEL, STATUS_STYLE } from "@/lib/format";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, testid }: { status: RequestStatus; testid?: string }) {
  return (
    <span
      data-testid={testid ?? "request-status-badge"}
      className={cn(
        "label-caps inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[10px]",
        STATUS_STYLE[status],
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full bg-current",
          status === "analyzing" && "animate-soft-pulse",
        )}
      />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function SeverityBadge({ severity, testid }: { severity: Severity; testid?: string }) {
  return (
    <span
      data-testid={testid}
      className={cn(
        "label-caps inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[10px]",
        SEVERITY_STYLE[severity],
        severity === "critical" && "animate-soft-pulse",
      )}
    >
      {severity}
    </span>
  );
}
