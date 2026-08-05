"use client";
import { Badge } from "@/components/ui/badge";
import { Loader2, CircleCheck, CircleX } from "lucide-react";

const STATUS_META: Record<string, { label: string; className: string; icon?: React.ReactNode }> = {
  running: { label: "Running", className: "bg-blue-500/10 text-blue-400", icon: <Loader2 className="w-3 h-3 animate-spin" /> },
  done: { label: "Complete", className: "bg-emerald-500/10 text-emerald-500", icon: <CircleCheck className="w-3 h-3" /> },
  error: { label: "Error", className: "bg-red-500/10 text-red-500", icon: <CircleX className="w-3 h-3" /> },
  queued: { label: "Queued", className: "bg-zinc-500/10 text-zinc-400" },
};

export function ScanStatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? { label: status, className: "bg-zinc-500/10 text-zinc-400" };
  return (
    <Badge className={`gap-1.5 ${meta.className}`}>
      {meta.icon}
      {meta.label}
    </Badge>
  );
}
