"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PortTable } from "@/components/scan/port-table";
import { ScanStatusBadge } from "@/components/shared/scan-status-badge";
import { CredResultCard } from "@/components/shared/cred-result-card";
import { AiApiCard } from "@/components/ai/ai-api-card";
import { RiskBadge } from "@/components/shared/risk-badge";
import { toast } from "sonner";
import { formatDate, formatDuration } from "@/lib/utils";
import {
  ArrowLeft,
  Trash2,
  Download,
  FileJson,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Clock,
  Cpu,
  ShieldAlert,
} from "lucide-react";
import type { AIAPIResult, CredResult, DiscoveredPort, Risk, Scan as ScanType } from "@/lib/types";

export default function ScanDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [scan, setScan] = React.useState<ScanType | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [showRaw, setShowRaw] = React.useState(false);

  // Credential check
  const [credResults, setCredResults] = React.useState<CredResult[] | null>(null);
  const [credRunning, setCredRunning] = React.useState(false);

  // AI discovery
  const [aiResults, setAiResults] = React.useState<AIAPIResult[] | null>(null);
  const [aiRunning, setAiRunning] = React.useState(false);
  const [aiPort, setAiPort] = React.useState("80");
  const [aiSsl, setAiSsl] = React.useState(false);

  const loadScan = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/scan/${id}`);
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      if (!res.ok) throw new Error(`Failed to load scan (${res.status})`);
      const data = await res.json();
      setScan(data);
      const ports: DiscoveredPort[] = data.ports_json ? JSON.parse(data.ports_json) : [];
      const httpish = ports.find((p) => ["http", "https"].includes(p.service?.toLowerCase()));
      if (httpish) {
        setAiPort(String(httpish.port));
        setAiSsl(httpish.service?.toLowerCase() === "https");
      }
    } catch (err) {
      toast.error("Could not load scan", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  }, [id]);

  React.useEffect(() => {
    loadScan();
  }, [loadScan]);

  const ports: DiscoveredPort[] = React.useMemo(
    () => (scan?.ports_json ? JSON.parse(scan.ports_json) : []),
    [scan]
  );
  const risks: Risk[] = React.useMemo(
    () => (scan?.risks_json ? JSON.parse(scan.risks_json) : []),
    [scan]
  );
  const openPorts = ports.filter((p) => p.state === "open");

  const handleDelete = async () => {
    if (!confirm("Delete this scan record?")) return;
    try {
      const res = await fetch(`/api/scan/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      toast.success("Scan deleted");
      router.push("/history");
    } catch (err) {
      toast.error("Delete failed", {
        description: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const runCredCheck = async () => {
    if (!scan) return;
    setCredRunning(true);
    setCredResults(null);
    try {
      const res = await fetch("/api/credential-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ip: scan.target,
          ports: openPorts.map((p) => ({ port: p.port, service: p.service })),
        }),
      });
      if (!res.ok) throw new Error("Credential check failed");
      const data = await res.json();
      setCredResults(data.results ?? []);
    } catch (err) {
      toast.error("Credential check failed", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setCredRunning(false);
    }
  };

  const runAiDiscovery = async () => {
    if (!scan) return;
    setAiRunning(true);
    setAiResults(null);
    try {
      const res = await fetch("/api/ai-discovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip: scan.target, port: Number(aiPort) || 80, ssl: aiSsl }),
      });
      if (!res.ok) throw new Error("AI discovery failed");
      const data = await res.json();
      setAiResults(data.results ?? []);
      if (!data.results?.length) {
        toast.info("No AI endpoints detected", { description: `Nothing found on port ${aiPort}` });
      }
    } catch (err) {
      toast.error("AI discovery failed", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setAiRunning(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 max-w-6xl">
        <div className="h-9 w-64 rounded-md bg-muted/50 animate-pulse" />
        <div className="h-32 rounded-lg bg-muted/50 animate-pulse" />
        <div className="h-64 rounded-lg bg-muted/50 animate-pulse" />
      </div>
    );
  }

  if (notFound || !scan) {
    return (
      <div className="max-w-xl mx-auto py-24 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 mx-auto text-muted-foreground/50" />
        <h1 className="text-xl font-bold">Scan not found</h1>
        <p className="text-sm text-muted-foreground">
          This scan may have been deleted, or the ID is invalid.
        </p>
        <Link
          href="/history"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
        >
          <ArrowLeft className="w-4 h-4" /> Back to history
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/history"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2 gap-1.5 text-muted-foreground")}
          >
            <ArrowLeft className="w-4 h-4" /> History
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight font-mono">{scan.target}</h1>
            <ScanStatusBadge status={scan.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            {scan.scan_type} scan · <span className="font-mono">{scan.port_range}</span> ·{" "}
            {formatDate(scan.created_at)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={`/api/export/json?ids=${scan.id}`}
            download
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
          >
            <FileJson className="w-4 h-4" /> JSON
          </a>
          <a
            href={`/api/export/csv?ids=${scan.id}`}
            download
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
          >
            <FileSpreadsheet className="w-4 h-4" /> CSV
          </a>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 text-red-400 hover:text-red-400"
            onClick={handleDelete}
          >
            <Trash2 className="w-4 h-4" /> Delete
          </Button>
        </div>
      </div>

      {/* Scan meta */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <Clock className="w-4 h-4 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Duration</p>
              <p className="font-mono text-sm font-medium">{formatDuration(scan.duration_ms)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <Cpu className="w-4 h-4 text-muted-foreground" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">OS detection</p>
              <p className="text-sm font-medium truncate">{scan.os_detection ?? "Not detected"}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <Download className="w-4 h-4 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Open ports</p>
              <p className="font-mono text-sm font-medium">{openPorts.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <ShieldAlert className="w-4 h-4 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Critical risks</p>
              <p className="font-mono text-sm font-medium">
                {risks.filter((r) => r.level === "critical").length}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Ports */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Open ports & services</CardTitle>
          <CardDescription>
            Ports detected by nmap{scan.raw_output ? " — raw output available below" : ""}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <PortTable ports={ports} risks={risks} />

          {risks.length > 0 && (
            <div>
              <p className="text-sm font-medium mb-2">Risk analysis</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {risks.map((r, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 rounded-md border border-border bg-muted/30 px-3 py-2"
                  >
                    <RiskBadge level={r.level} />
                    <div className="min-w-0">
                      <p className="text-xs font-medium">
                        {r.service}
                        <span className="text-muted-foreground font-mono"> :{r.port}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">{r.message}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" size="sm" onClick={() => setShowRaw(!showRaw)}>
              {showRaw ? "Hide" : "Show"} raw nmap output
            </Button>
            {scan.status === "error" && scan.raw_output && (
              <span className="text-xs text-red-400 font-mono">
                Scan reported an error — see raw output.
              </span>
            )}
          </div>
          {showRaw && scan.raw_output && (
            <ScrollArea className="h-64 rounded-md border border-border bg-black/60">
              <pre className="p-3 font-mono text-xs text-zinc-300 whitespace-pre-wrap break-all">
                {scan.raw_output}
              </pre>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      {/* Credential check */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <KeyRound className="w-4 h-4" /> Credential check
          </CardTitle>
          <CardDescription>
            Test open services against the credential wordlist (configured in Settings).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {credRunning ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> Checking services… this can take a while.
            </div>
          ) : credResults ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {credResults.map((r) => (
                  <CredResultCard key={`${r.service}-${r.port}`} result={r} />
                ))}
              </div>
              <Button variant="outline" size="sm" onClick={runCredCheck} disabled={openPorts.length === 0}>
                Re-run check
              </Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" onClick={runCredCheck} disabled={openPorts.length === 0} className="gap-2">
              <KeyRound className="w-4 h-4" />
              {openPorts.length === 0 ? "No open ports to test" : `Run credential check (${openPorts.length} services)`}
            </Button>
          )}
        </CardContent>
      </Card>

      {/* AI API discovery */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Cpu className="w-4 h-4" /> AI API discovery
          </CardTitle>
          <CardDescription>
            Probe this host for exposed LLM / inference / image-generation endpoints
            (Ollama, vLLM, ComfyUI, OpenAI-compatible proxies and more).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Port</label>
              <Select value={aiPort} onValueChange={(v) => setAiPort(v ?? "80")}>
                <SelectTrigger className="w-32 font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from(new Set([80, 443, ...openPorts.map((p) => p.port)])).map((p) => (
                    <SelectItem key={p} value={String(p)}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 pb-2 cursor-pointer">
              <Switch checked={aiSsl} onCheckedChange={setAiSsl} />
              <span className="text-sm">HTTPS</span>
            </label>
            <Button variant="outline" size="sm" onClick={runAiDiscovery} disabled={aiRunning} className="gap-2">
              {aiRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cpu className="w-4 h-4" />}
              {aiRunning ? "Probing…" : "Probe for AI APIs"}
            </Button>
          </div>

          {aiResults && aiResults.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {aiResults.map((r, i) => (
                <AiApiCard key={`${r.service}-${i}`} result={r} />
              ))}
            </div>
          )}
          {aiResults && aiResults.length === 0 && (
            <p className="text-sm text-muted-foreground">
              <Badge variant="outline">No AI endpoints detected</Badge>
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
