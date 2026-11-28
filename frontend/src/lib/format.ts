import { format, formatDistanceToNow } from "date-fns";
import type { RecommendationAction, RequestStatus, Severity } from "@/lib/types";

// Backend datetimes may arrive without an offset (motor returns naive UTC) — treat them as UTC.
export function toDate(s: string): Date {
  return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(s) ? s : `${s}Z`);
}
export const ago = (s: string) => formatDistanceToNow(toDate(s), { addSuffix: true });
export const stamp = (s: string) => format(toDate(s), "dd MMM yyyy · HH:mm");

export const STATUS_LABEL: Record<RequestStatus, string> = {
  analyzing: "Analyzing",
  needs_info: "Needs Info",
  pending_review: "Pending Review",
  decided: "Decided",
  analysis_failed: "Analysis Failed",
};

export const STATUS_STYLE: Record<RequestStatus, string> = {
  analyzing: "bg-blue-50 text-blue-800 border-blue-200",
  needs_info: "bg-sky-50 text-sky-900 border-sky-200",
  pending_review: "bg-amber-50 text-amber-800 border-amber-200",
  decided: "bg-emerald-50 text-emerald-800 border-emerald-200",
  analysis_failed: "bg-red-50 text-red-800 border-red-200",
};

export const ACTION_LABEL: Record<RecommendationAction, string> = {
  approved_environment: "Use approved environment",
  request_more_info: "Request more information",
  escalate_classification_review: "Escalate for classification review",
};

export const SEVERITY_STYLE: Record<Severity, string> = {
  low: "bg-slate-100 text-slate-700 border-slate-200",
  medium: "bg-amber-50 text-amber-800 border-amber-200",
  high: "bg-orange-100 text-orange-900 border-orange-300",
  critical: "bg-red-100 text-red-900 border-red-300",
};

export const pct = (n: number) => `${Math.round(n * 100)}%`;
