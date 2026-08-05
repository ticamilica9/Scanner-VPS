"use client";
import { Badge } from "@/components/ui/badge";
import { Check, Minus, Clock } from "lucide-react";
import type { ValidatedKey } from "@/lib/types";

interface ValidatedKeyBadgeProps {
  item: ValidatedKey;
  className?: string;
}

/**
 * Displays a (masked) API key with its service and validation state.
 */
export function ValidatedKeyBadge({ item, className }: ValidatedKeyBadgeProps) {
  const icon = item.valid ? (
    <Check className="w-3 h-3" />
  ) : item.valid === false && item.access_level ? (
    <Check className="w-3 h-3 opacity-50" />
  ) : (
    <Minus className="w-3 h-3" />
  );

  const stateClass = item.valid
    ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
    : "bg-zinc-500/10 text-zinc-400 border-zinc-500/20";

  return (
    <Badge variant="outline" className={`gap-1.5 font-mono ${stateClass} ${className ?? ""}`}>
      {icon}
      {item.key}
      <span className="text-muted-foreground normal-case">· {item.service}</span>
      {item.valid && <span className="normal-case font-medium">validated</span>}
    </Badge>
  );
}

export function PendingKeyBadge({ service }: { service: string }) {
  return (
    <Badge
      variant="outline"
      className="gap-1.5 bg-amber-500/10 text-amber-500 border-amber-500/30 font-mono"
    >
      <Clock className="w-3 h-3" />
      {service}
      <span className="text-muted-foreground normal-case">· checking…</span>
    </Badge>
  );
}
