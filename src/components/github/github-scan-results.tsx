"use client";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { RiskBadge } from "@/components/shared/risk-badge";
import type { GitHubFinding, KeyCategory, KeyStatus } from "@/lib/types";

/** Human-readable label for a finding type (kept client-safe). */
const TYPE_LABELS: Record<string, string> = {
  "ai-api-key": "AI API Key",
  "aws-key": "AWS Access Key",
  "stripe-key": "Stripe Secret Key",
  "groq-key": "Groq API Key",
  "zai-key": "Z.AI API Key",
  "database-url": "Database Password",
  "mongo-uri": "MongoDB URI",
  "private-key": "Private Key",
  "jwt-secret": "JWT Secret",
  "webhook-url": "Webhook URL",
  "smtp-credential": "SMTP Credential",
  "email-credential": "Email Credential",
  "login-credential": "Login Credentials",
  "telegram-token": "Telegram Bot Token",
  "generic-token": "Generic Token",
  "bitcoin-key": "Bitcoin Private Key",
  "api-key": "API Key",
  "potential-secret": "Potential Secret",
  "unknown": "Unknown",
};

function findingLabel(type: string): string {
  return TYPE_LABELS[type] ?? type;
}
import { formatDate } from "@/lib/utils";
import { cn } from "@/lib/utils";
import {
  Bitcoin,
  CheckCircle2,
  Database,
  ExternalLink,
  FileKey,
  FileSearch,
  GitBranch,
  Info,
  KeyRound,
  Lock,
  ShieldAlert,
  Ticket,
  User,
  Webhook,
  XCircle,
} from "lucide-react";

export const CATEGORY_OPTIONS: { value: KeyCategory | "all"; label: string }[] = [
  { value: "all", label: "All Categories" },
  { value: "database_password", label: "Database Password" },
  { value: "api_key", label: "API Key" },
  { value: "secret_key", label: "Secret Key" },
  { value: "token", label: "Token" },
  { value: "private_key", label: "Private Key" },
  { value: "credentials", label: "Credentials" },
  { value: "webhook", label: "Webhook" },
  { value: "crypto", label: "Crypto" },
];

export const SEVERITY_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "All Severities" },
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

export const STATUS_OPTIONS: { value: KeyStatus | "all"; label: string }[] = [
  { value: "all", label: "All Statuses" },
  { value: "active", label: "Active" },
  { value: "revoked", label: "Revoked" },
  { value: "unknown", label: "Unknown" },
];

const CATEGORY_ICONS: Record<KeyCategory, React.ComponentType<{ className?: string }>> = {
  database_password: Database,
  api_key: KeyRound,
  secret_key: Lock,
  token: Ticket,
  private_key: FileKey,
  credentials: User,
  webhook: Webhook,
  crypto: Bitcoin,
};

const STATUS_STYLES: Record<KeyStatus, string> = {
  active: "bg-green-500/10 text-green-500",
  revoked: "bg-red-500/10 text-red-500",
  unknown: "bg-muted text-muted-foreground",
};

interface GithubScanResultsProps {
  findings: GitHubFinding[];
  className?: string;
}

export function GithubScanResults({ findings, className }: GithubScanResultsProps) {
  const [search, setSearch] = React.useState("");
  const [severity, setSeverity] = React.useState("all");
  const [status, setStatus] = React.useState<KeyStatus | "all">("all");
  const [category, setCategory] = React.useState<KeyCategory | "all">("all");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return findings.filter((f) => {
      if (severity !== "all" && f.risk !== severity) return false;
      if (status !== "all" && (f.status ?? "unknown") !== status) return false;
      if (category !== "all" && f.category !== category) return false;
      if (!q) return true;
      const label = findingLabel(f.type).toLowerCase();
      const vendor = (f.vendor ?? "").toLowerCase();
      const keyName = (f.keyName ?? "").toLowerCase();
      return (
        vendor.includes(q) ||
        label.includes(q) ||
        keyName.includes(q) ||
        f.repo.toLowerCase().includes(q) ||
        f.file.toLowerCase().includes(q)
      );
    });
  }, [findings, search, severity, status, category]);

  if (findings.length === 0) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-2 py-14 text-center", className)}>
        <FileSearch className="w-8 h-8 text-muted-foreground/50" />
        <p className="text-sm text-muted-foreground">No keys found yet.</p>
        <p className="text-xs text-muted-foreground/70">
          Start a live scan to continuously hunt for exposed credentials, or run a one-time search.
        </p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-4", className)}>
      {/* Filter bar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by vendor or key type…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="grid grid-cols-3 gap-2 md:w-auto">
          <Select value={severity} onValueChange={(v) => setSeverity(v ?? "all")}>
            <SelectTrigger className="w-full md:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SEVERITY_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={(v) => setStatus((v ?? "all") as KeyStatus | "all")}>
            <SelectTrigger className="w-full md:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={category} onValueChange={(v) => setCategory((v ?? "all") as KeyCategory | "all")}>
            <SelectTrigger className="w-full md:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATEGORY_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        {filtered.length} of {findings.length} findings
      </p>

      {/* Result cards */}
      <div className="space-y-3">
        {filtered.map((f, i) => {
          const Icon = CATEGORY_ICONS[f.category ?? "secret_key"] ?? KeyRound;
          const label = findingLabel(f.type);
          const statusValue = f.status ?? "unknown";
          return (
            <div
              key={`${f.repo}#${f.file}#${f.line}#${i}`}
              className={cn(
                "rounded-lg border bg-card p-4 transition-colors hover:border-muted-foreground/30",
                f.risk === "critical" && "border-red-500/20 hover:border-red-500/40",
              )}
            >
              {/* Row 1: icon + type + info + badges */}
              <div className="flex items-center gap-2">
                <Icon
                  className={cn(
                    "w-4 h-4 shrink-0",
                    f.risk === "critical" ? "text-red-500" : f.risk === "high" ? "text-orange-500" : "text-muted-foreground",
                  )}
                />
                <span className="text-sm font-semibold">{label}</span>
                <TooltipProvider delay={100}>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <span className="inline-flex">
                          <Info className="w-3.5 h-3.5 text-muted-foreground/70 cursor-help" />
                        </span>
                      }
                    />
                    <TooltipContent>
                      <div className="text-xs space-y-1 max-w-xs">
                        <p>
                          <span className="text-muted-foreground">Category:</span> {f.category ?? "—"}
                        </p>
                        <p>
                          <span className="text-muted-foreground">Vendor:</span> {f.vendor ?? "—"}
                        </p>
                        <p>
                          <span className="text-muted-foreground">Type:</span> {f.type}
                        </p>
                        <p>
                          <span className="text-muted-foreground">AI validated:</span>{" "}
                          {f.ai_validated ? "yes" : "no"}
                        </p>
                        {f.maskedValue && (
                          <p>
                            <span className="text-muted-foreground">Value:</span>{" "}
                            <span className="font-mono">{f.maskedValue}</span>
                          </p>
                        )}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                <div className="ml-auto flex items-center gap-2">
                  <RiskBadge level={f.risk} />
                  <Badge className={cn("font-mono text-[11px] gap-1", STATUS_STYLES[statusValue])}>
                    {statusValue === "active" && <CheckCircle2 className="w-3 h-3" />}
                    {statusValue === "revoked" && <XCircle className="w-3 h-3" />}
                    {statusValue === "unknown" && <ShieldAlert className="w-3 h-3" />}
                    {statusValue === "active" ? "Active" : statusValue === "revoked" ? "Revoked" : "Unknown"}
                  </Badge>
                </div>
              </div>

              {/* Row 2: key name */}
              <p className="mt-2 font-mono text-sm font-semibold truncate">{f.keyName ?? label}</p>

              {/* Row 3: masked value */}
              {f.maskedValue ? (
                <p className="mt-1 font-mono text-sm text-foreground/80 truncate">{f.maskedValue}</p>
              ) : (
                <p className="mt-1 font-mono text-xs text-muted-foreground truncate">{f.match}</p>
              )}

              {/* Row 4: repo — file */}
              <div className="mt-3 flex items-center gap-1.5 min-w-0">
                <GitBranch className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <a
                  href={f.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-xs text-primary hover:underline truncate"
                >
                  {f.repo}
                </a>
                <span className="text-muted-foreground shrink-0">—</span>
                <span className="font-mono text-xs text-muted-foreground truncate">{f.file}</span>
                <ExternalLink className="w-3 h-3 text-muted-foreground shrink-0" />
              </div>

              {/* Row 5: timestamp + source */}
              <div className="mt-2 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{formatDate(f.created_at)}</span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {f.source === "github" ? "GitHub" : f.source ?? "GitHub"}
                </Badge>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
