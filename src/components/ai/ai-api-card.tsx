"use client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RiskBadge } from "@/components/shared/risk-badge";
import type { AIAPIResult } from "@/lib/types";
import { Cpu, Lock, LockOpen, KeyRound, Boxes } from "lucide-react";

const TYPE_LABELS: Record<AIAPIResult["type"], string> = {
  llm: "LLM",
  "image-gen": "Image Gen",
  proxy: "API Proxy",
  workflow: "Workflow",
  "inference-server": "Inference Server",
};

const STATUS_META: Record<AIAPIResult["status"], { label: string; className: string }> = {
  unprotected: { label: "Unprotected", className: "bg-red-500/10 text-red-500" },
  protected: { label: "Protected", className: "bg-emerald-500/10 text-emerald-500" },
  error: { label: "Error", className: "bg-zinc-500/10 text-zinc-400" },
  unknown: { label: "Unknown", className: "bg-zinc-500/10 text-zinc-400" },
};

export function AiApiCard({ result }: { result: AIAPIResult }) {
  const status = STATUS_META[result.status];

  return (
    <Card className="h-full hover:border-primary/40 transition-colors">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu className="w-4 h-4 shrink-0 text-muted-foreground" />
            <span className="font-semibold truncate">{result.service}</span>
          </div>
          <RiskBadge level={result.risk} />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Badge variant="outline" className="text-[11px]">
            {TYPE_LABELS[result.type] ?? result.type}
          </Badge>
          <Badge className={`gap-1 text-[11px] ${status.className}`}>
            {result.status === "unprotected" ? (
              <LockOpen className="w-3 h-3" />
            ) : result.status === "protected" ? (
              <Lock className="w-3 h-3" />
            ) : null}
            {status.label}
          </Badge>
          {result.exposesKeys && (
            <Badge className="gap-1 text-[11px] bg-red-500/10 text-red-500">
              <KeyRound className="w-3 h-3" /> exposes keys
            </Badge>
          )}
        </div>

        <code className="block rounded-md bg-muted/50 border border-border px-2.5 py-1.5 font-mono text-xs text-muted-foreground break-all">
          {result.endpoint}
        </code>

        {result.models && result.models.length > 0 && (
          <div>
            <p className="flex items-center gap-1 text-[11px] text-muted-foreground mb-1.5">
              <Boxes className="w-3 h-3" /> {result.models.length} model{result.models.length === 1 ? "" : "s"}
            </p>
            <div className="flex flex-wrap gap-1">
              {result.models.slice(0, 6).map((m) => (
                <span
                  key={m}
                  className="rounded bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
                >
                  {m}
                </span>
              ))}
              {result.models.length > 6 && (
                <span className="text-[11px] text-muted-foreground">
                  +{result.models.length - 6} more
                </span>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
