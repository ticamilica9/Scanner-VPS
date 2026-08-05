"use client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { CredResult } from "@/lib/types";
import { KeyRound, Timer, Repeat } from "lucide-react";

const STATUS_META: Record<CredResult["status"], string> = {
  vulnerable: "bg-red-500/10 text-red-500",
  secured: "bg-emerald-500/10 text-emerald-500",
  error: "bg-zinc-500/10 text-zinc-400",
  skipped: "bg-zinc-500/10 text-zinc-400",
};

export function CredResultCard({ result }: { result: CredResult }) {
  const meta = STATUS_META[result.status];
  const statusLabel = result.status === "vulnerable" ? "Vulnerable" : result.status;

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <KeyRound className="w-4 h-4 shrink-0 text-muted-foreground" />
            <span className="font-mono font-semibold truncate">
              {result.service}
              <span className="text-muted-foreground font-normal">:{result.port}</span>
            </span>
          </div>
          <Badge className={meta + " capitalize shrink-0"}>{statusLabel}</Badge>
        </div>

        {result.status === "vulnerable" && result.credentials && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Credentials:</span>
            <code className="px-2 py-0.5 rounded bg-red-500/10 text-red-400 font-mono text-xs border border-red-500/20">
              {result.credentials.user} : {result.credentials.pass || "(empty)"}
            </code>
          </div>
        )}

        {result.message && (
          <p className="text-xs text-muted-foreground">{result.message}</p>
        )}

        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Repeat className="w-3 h-3" />
            {result.attempts} attempts
          </span>
          <span className="flex items-center gap-1">
            <Timer className="w-3 h-3" />
            {(result.duration_ms / 1000).toFixed(1)}s
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
