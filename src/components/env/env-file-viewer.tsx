"use client";
import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RiskBadge } from "@/components/shared/risk-badge";
import { ValidatedKeyBadge } from "@/components/shared/validated-key-badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { EnvFinding } from "@/lib/types";
import { ChevronDown, FileText, KeyRound, HardDrive } from "lucide-react";
import { cn } from "@/lib/utils";

const TYPE_LABELS: Record<EnvFinding["type"], string> = {
  "env-file": "Env File",
  backup: "Backup",
  "git-exposure": "Git Exposure",
  "directory-listing": "Directory Listing",
  "log-file": "Log File",
  "config-file": "Config File",
};

/**
 * Masks likely secret values in file content before display.
 */
function maskSecrets(content: string): string {
  return content
    .split("\n")
    .map((line) => {
      const m = line.match(/^(\s*[A-Za-z0-9_.-]+)\s*[=:]\s*(.+)$/);
      if (!m) return line;
      const value = m[2].trim();
      if (value.length <= 12 || /^(true|false|null|\d+|\{\s*\}|\[\s*\])$/i.test(value)) return line;
      return `${m[1]} = ${value.slice(0, 4)}…${value.slice(-3)}`;
    })
    .join("\n");
}

interface EnvFileViewerProps {
  finding: EnvFinding;
  defaultOpen?: boolean;
}

export function EnvFileViewer({ finding, defaultOpen = false }: EnvFileViewerProps) {
  const [open, setOpen] = React.useState(defaultOpen);

  const keyCount = finding.extracted_keys?.length ?? 0;

  return (
    <Card className={cn("overflow-hidden", finding.risk === "critical" && "border-red-500/30")}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-accent/40 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 shrink-0 text-muted-foreground" />
          <code className="font-mono text-sm truncate">{finding.url}</code>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge variant="outline" className="font-mono text-[11px]">
            {TYPE_LABELS[finding.type] ?? finding.type}
          </Badge>
          {keyCount > 0 && (
            <Badge className="gap-1 bg-red-500/10 text-red-500 font-mono text-[11px]">
              <KeyRound className="w-3 h-3" /> {keyCount} key{keyCount === 1 ? "" : "s"}
            </Badge>
          )}
          <RiskBadge level={finding.risk} />
          <ChevronDown
            className={cn("w-4 h-4 text-muted-foreground transition-transform", open && "rotate-180")}
          />
        </div>
      </button>

      {open && (
        <CardContent className="pt-0 pb-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <HardDrive className="w-3 h-3" />
              {finding.size != null ? `${(finding.size / 1024).toFixed(1)} KB` : "size unknown"}
            </span>
            <span className="text-muted-foreground/60">Sensitive values are masked below.</span>
          </div>

          {finding.content && (
            <ScrollArea className="h-48 rounded-md border border-border bg-black/50">
              <pre className="p-3 font-mono text-xs text-zinc-300 whitespace-pre-wrap break-all">
                {maskSecrets(finding.content.slice(0, 4000))}
                {finding.content.length > 4000 && (
                  <span className="text-yellow-500">… (truncated)</span>
                )}
              </pre>
            </ScrollArea>
          )}

          {keyCount > 0 && (
            <div>
              <p className="text-xs text-muted-foreground mb-1.5">Extracted keys</p>
              <div className="flex flex-wrap gap-1.5">
                {finding.extracted_keys.map((k, i) => (
                  <ValidatedKeyBadge key={`${k.key}-${i}`} item={k} />
                ))}
              </div>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}
