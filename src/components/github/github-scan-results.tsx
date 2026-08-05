"use client";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import type { GitHubFinding, KeyCategory, KeyStatus, ValidationResult } from "@/lib/types";
import { formatDate, cn } from "@/lib/utils";
import {
  Bitcoin,
  CheckCircle2,
  ChevronRight,
  Database,
  ExternalLink,
  FileKey,
  FileSearch,
  GitBranch,
  Info,
  KeyRound,
  Loader2,
  Lock,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  User,
  Webhook,
  XCircle,
} from "lucide-react";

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
  { value: "invalid", label: "Invalid" },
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
  invalid: "bg-muted text-muted-foreground",
  unknown: "bg-muted text-muted-foreground",
};

/* --------------------------------------------------------------------------
 * Result sections — findings are grouped into collapsible, labeled sections.
 * ------------------------------------------------------------------------ */

type SectionId = "ai" | "database" | "generic" | "email" | "cloud";

const SECTIONS: { id: SectionId; label: string; emoji: string }[] = [
  { id: "ai", label: "AI API Keys", emoji: "🤖" },
  { id: "database", label: "Database Credentials", emoji: "🗄️" },
  { id: "generic", label: "Generic Secrets", emoji: "🔑" },
  { id: "email", label: "Email & Messaging", emoji: "📧" },
  { id: "cloud", label: "Cloud Keys", emoji: "☁️" },
];

const AI_VENDORS = [
  "openai", "anthropic", "groq", "huggingface", "z.ai", "gemini",
  "mistral", "cohere", "replicate", "deepseek", "google",
];
const DB_VENDORS = ["postgresql", "postgres", "mysql", "mongodb", "redis", "mariadb", "sqlite"];
const CLOUD_VENDORS = ["aws", "gcp", "azure", "amazon"];
const MESSAGING_VENDORS = ["smtp", "email", "telegram", "slack", "discord", "twilio", "sendgrid", "mailgun"];

/** Assign a finding to one of the fixed result sections. */
function sectionForFinding(f: GitHubFinding): SectionId {
  const vendor = (f.vendor ?? "").toLowerCase();
  const type = f.type;
  const raw = `${f.maskedValue ?? ""} ${f.match ?? ""}`.toLowerCase();

  if (
    type === "ai-api-key" || type === "groq-key" || type === "zai-key" ||
    AI_VENDORS.some((v) => vendor.includes(v))
  ) {
    return "ai";
  }
  if (
    type === "database-url" || type === "mongo-uri" ||
    DB_VENDORS.some((v) => vendor.includes(v)) ||
    raw.includes("postgres://") || raw.includes("mysql://") || raw.includes("mongodb")
  ) {
    return "database";
  }
  if (
    type === "aws-key" ||
    CLOUD_VENDORS.some((v) => vendor.includes(v)) ||
    raw.includes("akia")
  ) {
    return "cloud";
  }
  if (
    type === "smtp-credential" || type === "email-credential" ||
    type === "telegram-token" || type === "webhook-url" ||
    MESSAGING_VENDORS.some((v) => vendor.includes(v))
  ) {
    return "email";
  }
  // Fallback: JWT secrets, private keys, login credentials, crypto, Stripe, …
  return "generic";
}

interface GithubScanResultsProps {
  findings: GitHubFinding[];
  className?: string;
  /** Finding ids currently being validated (spinner on those cards). */
  validatingIds?: string[];
  /** Latest validation verdict per finding id. */
  validationResults?: Record<string, ValidationResult>;
  /** Validate a single finding (server-side lookup by finding id). */
  onValidate?: (finding: GitHubFinding) => void;
  /** Validate every key that has not been checked yet, sequentially. */
  onValidateAll?: () => void;
  /** Bulk validation progress, shown next to the Validate All button. */
  validationProgress?: { done: number; total: number } | null;
}

export function GithubScanResults({
  findings,
  className,
  validatingIds = [],
  validationResults = {},
  onValidate,
  onValidateAll,
  validationProgress = null,
}: GithubScanResultsProps) {
  const [search, setSearch] = React.useState("");
  const [severity, setSeverity] = React.useState("all");
  const [status, setStatus] = React.useState<KeyStatus | "all">("all");
  const [category, setCategory] = React.useState<KeyCategory | "all">("all");
  const [collapsed, setCollapsed] = React.useState<Partial<Record<SectionId, boolean>>>({});
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());
  const toggleExpanded = (f: GitHubFinding) => {
    const key = `${f.repo}#${f.file}#${f.line}`;
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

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

  const grouped = React.useMemo(() => {
    const map = new Map<SectionId, GitHubFinding[]>();
    for (const f of filtered) {
      const s = sectionForFinding(f);
      const list = map.get(s) ?? [];
      list.push(f);
      map.set(s, list);
    }
    return map;
  }, [filtered]);

  const validatingSet = React.useMemo(() => new Set(validatingIds), [validatingIds]);

  const toggleSection = (id: SectionId) =>
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));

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

      {/* Count + bulk validation */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {filtered.length} of {findings.length} findings
        </p>
        <div className="flex items-center gap-2">
          {validationProgress && (
            <span className="text-xs text-muted-foreground tabular-nums">
              Validating {validationProgress.done}/{validationProgress.total}…
            </span>
          )}
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            onClick={onValidateAll}
            disabled={!onValidateAll || findings.length === 0 || validationProgress !== null}
          >
            {validationProgress ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            {validationProgress ? "Validating…" : "Validate All"}
          </Button>
        </div>
      </div>

      {/* Grouped result cards */}
      <div className="space-y-4">
        {SECTIONS.map((section) => {
          const items = grouped.get(section.id) ?? [];
          if (items.length === 0) return null;
          const isCollapsed = Boolean(collapsed[section.id]);
          return (
            <div key={section.id} className="rounded-lg border bg-card overflow-hidden">
              <button
                type="button"
                onClick={() => toggleSection(section.id)}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-muted/40 transition-colors"
              >
                <span className="text-base leading-none">{section.emoji}</span>
                <span className="text-sm font-semibold">{section.label}</span>
                <Badge variant="secondary" className="font-mono text-[11px]">
                  {items.length}
                </Badge>
                <ChevronRight
                  className={cn(
                    "w-4 h-4 text-muted-foreground ml-auto transition-transform",
                    !isCollapsed && "rotate-90",
                  )}
                />
              </button>
              {!isCollapsed && (
                <div className="space-y-3 px-4 pb-4">
                  {items.map((f, i) => {
                    const Icon = CATEGORY_ICONS[f.category ?? "secret_key"] ?? KeyRound;
                    const label = findingLabel(f.type);
                    const validation = f.id ? validationResults[f.id] : undefined;
                    const isValidating = Boolean(f.id && validatingSet.has(f.id));
                    const statusValue: KeyStatus = validation
                      ? validation.status === "unvalidatable"
                        ? "unknown"
                        : validation.status
                      : (f.status ?? "unknown");
                    return (
                      <div
                        key={`${f.repo}#${f.file}#${f.line}#${i}`}
                        className={cn(
                          "rounded-lg border bg-card p-4 transition-colors hover:border-muted-foreground/30",
                          f.risk === "critical" && "border-red-500/20 hover:border-red-500/40",
                        )}
                      >
                        {/* Row 1: icon + type + info + badges + validate */}
                        <div className="flex items-center gap-2">
                          <Icon
                            className={cn(
                              "w-4 h-4 shrink-0",
                              f.risk === "critical"
                                ? "text-red-500"
                                : f.risk === "high"
                                  ? "text-orange-500"
                                  : "text-muted-foreground",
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
                              {(statusValue === "unknown" || statusValue === "invalid") && (
                                <ShieldAlert className="w-3 h-3" />
                              )}
                              {statusValue === "active"
                                ? validation
                                  ? "Active ✅"
                                  : "Active"
                                : statusValue === "revoked"
                                  ? validation
                                    ? "Revoked ❌"
                                    : "Revoked"
                                  : statusValue === "invalid"
                                    ? "Invalid"
                                    : "Unknown"}
                            </Badge>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                              onClick={() => onValidate?.(f)}
                              disabled={isValidating || !f.id || !onValidate}
                            >
                              {isValidating ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <ScanSearch className="w-3.5 h-3.5" />
                              )}
                              {isValidating ? "Checking…" : "Validate"}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                              onClick={() => {
                                const text = `${f.repo}/${f.file}:${f.line}\nType: ${label}\nValue: ${f.maskedValue || f.match}\n${f.url}`;
                                navigator.clipboard.writeText(text);
                              }}
                              title="Copy details"
                            >
                              <FileKey className="w-3.5 h-3.5" />
                              Copy
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                              onClick={() => toggleExpanded(f)}
                              title="View details"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              View
                            </Button>
                          </div>
                        </div>

                        {/* Validation verdict */}
                        {validation && (
                          <p
                            className={cn(
                              "mt-2 text-[11px] flex items-center gap-1.5",
                              validation.status === "active"
                                ? "text-green-500"
                                : validation.status === "revoked"
                                  ? "text-red-400"
                                  : "text-muted-foreground",
                            )}
                          >
                            <span>
                              {validation.status === "active" ? "✅" : validation.status === "revoked" ? "❌" : "ℹ️"}
                            </span>
                            {validation.message}
                          </p>
                        )}

                        {/* Inline detail panel (View toggle) */}
                        {expanded.has(`${f.repo}#${f.file}#${f.line}`) && (
                          <div className="mt-3 p-3 rounded-md bg-muted/50 border text-xs space-y-2">
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <span className="text-muted-foreground">Repository:</span>{" "}
                                <span className="font-medium">{f.repo}</span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">File:</span>{" "}
                                <span className="font-medium">{f.file}</span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">Line:</span>{" "}
                                <span className="font-medium">{f.line}</span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">Category:</span>{" "}
                                <span className="font-medium">{f.category ?? "—"}</span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">Vendor:</span>{" "}
                                <span className="font-medium">{f.vendor ?? "—"}</span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">Risk:</span>{" "}
                                <span className="font-medium capitalize">{f.risk}</span>
                              </div>
                              {f.ai_validated !== undefined && (
                                <div>
                                  <span className="text-muted-foreground">AI validated:</span>{" "}
                                  <span className="font-medium">{f.ai_validated ? "Yes" : "No"}</span>
                                </div>
                              )}
                              <div>
                                <span className="text-muted-foreground">Status:</span>{" "}
                                <span className="font-medium capitalize">{f.status ?? "unknown"}</span>
                              </div>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Full match:</span>
                              <pre className="mt-1 p-2 rounded bg-background font-mono text-[11px] whitespace-pre-wrap break-all">{f.match}</pre>
                            </div>
                            <div>
                              <span className="text-muted-foreground">URL:</span>{" "}
                              <a href={f.url} target="_blank" className="text-primary hover:underline break-all">{f.url}</a>
                            </div>
                          </div>
                        )}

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
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <p className="py-6 text-center text-xs text-muted-foreground">
            No findings match the current filters.
          </p>
        )}
      </div>
    </div>
  );
}
