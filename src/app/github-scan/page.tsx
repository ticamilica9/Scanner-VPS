"use client";
import * as React from "react";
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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { GithubScanResults } from "@/components/github/github-scan-results";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { GitHubFinding, GitHubScanStats, ValidationResult } from "@/lib/types";
import {
  Activity,
  FileSearch,
  Github,
  KeyRound,
  Loader2,
  Play,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
} from "lucide-react";

const PATTERNS = [
  { value: "all", label: "All built-in patterns" },
  { value: "api-keys", label: "API keys" },
  { value: "env-files", label: "Env files" },
  { value: "credentials", label: "Credentials & database URLs" },
  { value: "private-keys", label: "Private keys" },
];

const MAX_RESULTS = [10, 25, 50, 100];

const EMPTY_STATS: GitHubScanStats = {
  scanId: "github-live",
  running: false,
  events: 0,
  files_scanned: 0,
  keys_found: 0,
  ai_validated: 0,
  patterns_used: 0,
  repos_scanned: 0,
  active: 0,
  revoked: 0,
  unknown: 0,
  categories: 0,
  started_at: null,
};

const COUNTERS: { key: keyof GitHubScanStats; label: string }[] = [
  { key: "events", label: "Events" },
  { key: "files_scanned", label: "Files" },
  { key: "keys_found", label: "Found" },
  { key: "ai_validated", label: "AI validated" },
  { key: "patterns_used", label: "Patterns" },
  { key: "repos_scanned", label: "Repos" },
];

function findingKey(f: GitHubFinding): string {
  return `${f.repo}#${f.file}#${f.line}#${f.type}#${f.maskedValue ?? f.match}`;
}

export default function GithubScanPage() {
  const [query, setQuery] = React.useState("");
  const [pattern, setPattern] = React.useState("all");
  const [maxResults, setMaxResults] = React.useState("20");
  const [token, setToken] = React.useState("");
  const [findings, setFindings] = React.useState<GitHubFinding[]>([]);
  const [stats, setStats] = React.useState<GitHubScanStats>(EMPTY_STATS);
  const [running, setRunning] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // On-demand validation state: latest verdict per finding id + ids in flight.
  const [validated, setValidated] = React.useState<Record<string, ValidationResult>>({});
  const [validating, setValidating] = React.useState<string[]>([]);
  const [validationProgress, setValidationProgress] = React.useState<{ done: number; total: number } | null>(null);
  const esRef = React.useRef<EventSource | null>(null);

  const attachStream = React.useCallback((scanId: string) => {
    esRef.current?.close();
    const es = new EventSource(`/api/github-scan/stream?scanId=${scanId}`);
    esRef.current = es;

    es.onmessage = (event) => {
      let msg: { type: string; data: unknown };
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === "finding") {
        const f = msg.data as GitHubFinding;
        setFindings((prev) => {
          const k = findingKey(f);
          if (prev.some((p) => findingKey(p) === k)) return prev;
          return [f, ...prev].slice(0, 500);
        });
      } else if (msg.type === "stats") {
        setStats(msg.data as GitHubScanStats);
      } else if (msg.type === "complete") {
        setStats(msg.data as GitHubScanStats);
        setRunning(false);
        es.close();
        esRef.current = null;
      } else if (msg.type === "error") {
        setError(String(msg.data));
        setRunning(false);
        es.close();
        esRef.current = null;
      }
    };

    es.onerror = () => {
      // Stream closed (scan finished server-side or connection lost).
      es.close();
      esRef.current = null;
      setRunning(false);
    };
  }, []);

  // Restore state on mount: fetch last live-scan stats/findings and re-attach
  // the stream if a scan is still running server-side.
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/github-scan");
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        if (data.stats) setStats(data.stats);
        if (Array.isArray(data.findings) && data.findings.length) {
          setFindings(data.findings);
        }
        if (data.stats?.running) {
          setRunning(true);
          attachStream(data.stats.scanId);
        }
      } catch {
        // Non-fatal — fresh page state is fine.
      }
    })();
    return () => {
      cancelled = true;
      esRef.current?.close();
    };
  }, [attachStream]);

  const startLiveScan = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/github-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "live",
          ...(query.trim() ? { query: query.trim() } : { patterns: pattern }),
          maxResults: Number(maxResults),
          githubToken: token.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Failed to start scan (${res.status})`);
      }
      const data = await res.json();
      setFindings([]);
      setStats(EMPTY_STATS);
      setValidated({});
      setValidating([]);
      setValidationProgress(null);
      setRunning(true);
      attachStream(data.scanId);
      toast.success("Live scan started", {
        description: "Streaming findings and stats in real time.",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      toast.error("Could not start live scan", { description: message });
    } finally {
      setLoading(false);
    }
  };

  const stopLiveScan = async () => {
    try {
      await fetch("/api/github-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "stop" }),
      });
      // The server emits a 'complete' event which flips running off.
    } catch {
      setRunning(false);
    }
  };

  const deleteAll = async () => {
    setFindings([]);
    setValidated({});
    setValidating([]);
    setValidationProgress(null);
    try {
      await fetch("/api/github-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "clear" }),
      });
    } catch {
      // Local clear is enough.
    }
  };

  /**
   * Validate a single key on demand. The client only sends the finding id —
   * the full key is resolved server-side from the secret store and never
   * leaves the server.
   */
  const validateFinding = React.useCallback(async (finding: GitHubFinding) => {
    if (!finding.id) {
      toast.info("Cannot validate", {
        description: "This finding has no key stored server-side — re-run the scan.",
      });
      return;
    }
    setValidating((prev) => (prev.includes(finding.id!) ? prev : [...prev, finding.id!]));
    try {
      const res = await fetch("/api/github-scan/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyType: finding.type, value: finding.id }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<ValidationResult>;
      if (!res.ok || !data.status) {
        throw new Error(data.message || `Validation failed (${res.status})`);
      }
      setValidated((prev) => ({ ...prev, [finding.id!]: data as ValidationResult }));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setValidated((prev) => ({
        ...prev,
        [finding.id!]: { status: "unvalidatable", message },
      }));
      toast.error("Validation failed", { description: message });
    } finally {
      setValidating((prev) => prev.filter((id) => id !== finding.id));
    }
  }, []);

  /** Validate every key that has not been checked yet, sequentially. */
  const validateAll = React.useCallback(async () => {
    const targets = findings.filter((f) => f.id && !(f.id in validated));
    if (targets.length === 0) {
      toast.info("Nothing to validate", { description: "All keys have already been checked." });
      return;
    }
    setValidationProgress({ done: 0, total: targets.length });
    for (let i = 0; i < targets.length; i++) {
      await validateFinding(targets[i]);
      setValidationProgress({ done: i + 1, total: targets.length });
      if (i < targets.length - 1) {
        // Throttle between checks so vendor APIs aren't hammered.
        await new Promise((r) => setTimeout(r, 150));
      }
    }
    setValidationProgress(null);
    toast.success(`Validated ${targets.length} keys`, {
      description: "Each card now shows its verdict.",
    });
  }, [findings, validated, validateFinding]);

  const runOnce = async () => {
    const q = query.trim();
    if (!q) {
      toast.info("Using built-in patterns", {
        description: PATTERNS.find((p) => p.value === pattern)?.label ?? "All built-in patterns",
      });
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/github-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "once",
          ...(q ? { query: q } : { patterns: pattern }),
          maxResults: Number(maxResults),
          githubToken: token.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Search failed (${res.status})`);
      }
      const data = await res.json();
      setFindings(data.findings ?? []);
      setValidated({});
      setValidating([]);
      setValidationProgress(null);
      if (!data.findings?.length) {
        toast.info("No results", {
          description: "Try a different keyword or pattern, or use a GitHub token.",
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      toast.error("GitHub search failed", { description: message });
    } finally {
      setLoading(false);
    }
  };

  const activeCount = findings.filter((f) => f.status === "active").length;
  const criticalCount = findings.filter((f) => f.risk === "critical").length;
  const categories = new Set(findings.map((f) => f.category).filter(Boolean)).size;

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">GitHub Secret Scanner</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Hunt exposed credentials in public GitHub code — live or one-shot.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={running ? stopLiveScan : startLiveScan}
            disabled={loading}
            variant={running ? "secondary" : "default"}
            className="gap-2"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : running ? (
              <Square className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            {running ? "Stop Scan" : "Start Live Scan"}
          </Button>
          <Button onClick={runOnce} disabled={loading || running} variant="outline" className="gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanSearch className="w-4 h-4" />}
            Search Once
          </Button>
          <Button
            onClick={deleteAll}
            disabled={findings.length === 0}
            variant="ghost"
            className="gap-2 text-red-400 hover:text-red-300"
          >
            <Trash2 className="w-4 h-4" />
            Delete All
          </Button>
        </div>
      </div>

      {/* Live stats counters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-3 gap-3 md:grid-cols-6">
            {COUNTERS.map((c) => (
              <div key={c.key} className="flex flex-col items-center gap-1 text-center">
                <span className="text-2xl font-bold tabular-nums">{stats[c.key] as number}</span>
                <span className="text-[11px] text-muted-foreground uppercase tracking-wide">{c.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span
                className={cn(
                  "w-2 h-2 rounded-full",
                  running ? "bg-green-500 animate-pulse" : "bg-muted-foreground/40",
                )}
              />
              {running ? "Live scan running" : "Scan idle"}
            </span>
            <span className="font-mono">scan {stats.scanId}</span>
          </div>
        </CardContent>
      </Card>

      {/* Stats cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground truncate">Total Keys</p>
            <p className="text-3xl font-bold mt-1 tabular-nums">{findings.length}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {criticalCount > 0 ? `${criticalCount} critical` : "No critical findings"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground truncate">Active / At Risk</p>
              <ShieldAlert className="w-4 h-4 text-red-500/70" />
            </div>
            <p className="text-3xl font-bold mt-1 tabular-nums">{activeCount}</p>
            <p className="text-xs text-muted-foreground mt-1">{stats.active} live · {stats.unknown} unknown</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground truncate">Revoked / Safe</p>
              <ShieldCheck className="w-4 h-4 text-green-500/70" />
            </div>
            <p className="text-3xl font-bold mt-1 tabular-nums">{stats.revoked}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {findings.filter((f) => f.risk === "low").length} low risk
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground truncate">Categories</p>
              <FileSearch className="w-4 h-4 text-muted-foreground/70" />
            </div>
            <p className="text-3xl font-bold mt-1 tabular-nums">{categories || stats.categories}</p>
            <p className="text-xs text-muted-foreground mt-1">{stats.ai_validated} AI validated</p>
          </CardContent>
        </Card>
      </div>

      {/* Scan configuration */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Github className="w-4 h-4" /> Scan configuration
          </CardTitle>
          <CardDescription>
            Live mode loops through built-in pattern queries continuously and streams every key as it
            is found. Unauthenticated requests are rate-limited to 10/min — a GitHub token raises the
            limit to 30/min.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-1.5" htmlFor="gh-keyword">
                Keyword / query <span className="text-muted-foreground font-normal">(optional)</span>
              </label>
              <Input
                id="gh-keyword"
                placeholder="e.g. OPENAI_API_KEY, gsk_, TELEGRAM_BOT_TOKEN"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="font-mono"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Pattern</label>
              <Select value={pattern} onValueChange={(v) => setPattern(v ?? "all")}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PATTERNS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Max results / pass</label>
              <Select value={maxResults} onValueChange={(v) => setMaxResults(v ?? "20")}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MAX_RESULTS.map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="mt-4">
            <label className="block text-sm font-medium mb-1.5" htmlFor="gh-token">
              GitHub token <span className="text-muted-foreground font-normal">(optional)</span>
            </label>
            <div className="relative max-w-md">
              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="gh-token"
                type="password"
                placeholder="ghp_…"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="pl-9 font-mono"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <Card className="border-red-500/30">
          <CardContent className="p-4 text-sm text-red-400 font-mono">{error}</CardContent>
        </Card>
      )}

      {loading && !running && findings.length === 0 && (
        <div className="space-y-2">
          <div className="h-8 w-56 rounded-md bg-muted/50 animate-pulse" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 rounded-md bg-muted/50 animate-pulse" />
          ))}
        </div>
      )}

      <GithubScanResults
        findings={findings}
        validatingIds={validating}
        validationResults={validated}
        validationProgress={validationProgress}
        onValidate={validateFinding}
        onValidateAll={validateAll}
      />

      {!loading && findings.length === 0 && (
        <div className="rounded-lg border border-dashed py-10 text-center">
          <Activity className="w-8 h-8 mx-auto text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground mt-2">
            Results will appear here as keys are found.
          </p>
        </div>
      )}
    </div>
  );
}
