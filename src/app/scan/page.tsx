"use client";
import * as React from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScanForm } from "@/components/scan/scan-form";
import { BatchForm } from "@/components/scan/batch-form";
import { ScanProgress } from "@/components/scan/scan-progress";
import { PortTable } from "@/components/scan/port-table";
import { CredResultCard } from "@/components/shared/cred-result-card";
import { RiskBadge } from "@/components/shared/risk-badge";
import { toast } from "sonner";
import { KeyRound, Loader2, RotateCcw, Terminal, ScanLine } from "lucide-react";
import type { CredResult, DiscoveredPort, Risk, Scan as ScanType } from "@/lib/types";

async function fetchScanUntilDone(id: string, maxTries = 20): Promise<ScanType> {
  for (let i = 0; i < maxTries; i++) {
    const res = await fetch(`/api/scan/${id}`);
    if (res.ok) {
      const scan = await res.json();
      if (scan.status !== "running") return scan;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  const res = await fetch(`/api/scan/${id}`);
  if (!res.ok) throw new Error("Scan record not found");
  return res.json();
}

export default function ScanPage() {
  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Scanner</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Single-target nmap scans with live output, or batched scans across many targets.
        </p>
      </div>

      <Tabs defaultValue="single">
        <TabsList>
          <TabsTrigger value="single">Single scan</TabsTrigger>
          <TabsTrigger value="batch">Batch scan</TabsTrigger>
        </TabsList>
        <TabsContent value="single">
          <SingleScan />
        </TabsContent>
        <TabsContent value="batch">
          <BatchScan />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SingleScan() {
  const [scanId, setScanId] = React.useState<string | null>(null);
  const [credCheck, setCredCheck] = React.useState(false);
  const [scan, setScan] = React.useState<ScanType | null>(null);
  const [credResults, setCredResults] = React.useState<CredResult[] | null>(null);
  const [credRunning, setCredRunning] = React.useState(false);
  const [showRaw, setShowRaw] = React.useState(false);

  const ports: DiscoveredPort[] = React.useMemo(
    () => (scan?.ports_json ? JSON.parse(scan.ports_json) : []),
    [scan]
  );
  const risks: Risk[] = React.useMemo(
    () => (scan?.risks_json ? JSON.parse(scan.risks_json) : []),
    [scan]
  );
  const openPorts = ports.filter((p) => p.state === "open");

  const handleStarted = React.useCallback((id: string, options: { credCheck: boolean }) => {
    setScanId(id);
    setCredCheck(options.credCheck);
    setScan(null);
    setCredResults(null);
  }, []);

  const handleComplete = React.useCallback(
    async (summary: unknown) => {
      try {
        const record = await fetchScanUntilDone(scanId!);
        setScan(record);
        if (record.status === "error") {
          toast.error("Scan failed", {
            description: record.raw_output ?? "Unknown error",
          });
        }
        if (credCheck && record.status === "done") {
          await runCredCheck(record);
        }
      } catch (err) {
        toast.error("Could not load scan results", {
          description: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [scanId, credCheck]
  );

  // If the stream reports an error (e.g. nmap missing), load the persisted
  // record so the results view still renders the error state.
  const handleStreamError = React.useCallback(async (message: string) => {
    try {
      const record = await fetchScanUntilDone(scanId!, 5);
      setScan(record);
    } catch {
      // Keep the terminal error view as-is.
    }
  }, [scanId]);

  const runCredCheck = async (record: ScanType) => {
    const parsedPorts: DiscoveredPort[] = record.ports_json ? JSON.parse(record.ports_json) : [];
    const open = parsedPorts.filter((p) => p.state === "open");
    if (open.length === 0) return;

    setCredRunning(true);
    setCredResults(null);
    try {
      const res = await fetch("/api/credential-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ip: record.target,
          ports: open.map((p) => ({ port: p.port, service: p.service })),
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

  const reset = () => {
    setScanId(null);
    setScan(null);
    setCredResults(null);
    setCredRunning(false);
  };

  if (!scanId) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ScanLine className="w-4 h-4" /> New scan
          </CardTitle>
          <CardDescription>
            Configure the target and options. Progress streams live below after starting.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ScanForm onScanStarted={handleStarted} />
        </CardContent>
      </Card>
    );
  }

  const done = Boolean(scan) || Boolean(credResults);

  return (
    <div className="space-y-6">
      {!done && (
        <>
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Scanning <span className="font-mono text-foreground">{scan?.target ?? "target"}</span>
            </p>
            <Button variant="outline" size="sm" onClick={reset} className="gap-1.5">
              <RotateCcw className="w-3.5 h-3.5" /> New scan
            </Button>
          </div>
          <ScanProgress scanId={scanId} onComplete={handleComplete} onError={handleStreamError} />
        </>
      )}

      {scan && (
        <>
          {/* Summary */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Terminal className="w-4 h-4" /> Results —{" "}
                  <span className="font-mono">{scan.target}</span>
                </span>
                <Button variant="outline" size="sm" onClick={reset} className="gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" /> New scan
                </Button>
              </CardTitle>
              <CardDescription>
                Port range <span className="font-mono">{scan.port_range}</span> · {scan.port_range && openPorts.length > 0 ? `${openPorts.length} open` : "no open ports"}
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

              <Button variant="outline" size="sm" onClick={() => setShowRaw(!showRaw)}>
                {showRaw ? "Hide" : "Show"} raw nmap output
              </Button>
              {showRaw && scan.raw_output && (
                <pre className="rounded-md border border-border bg-black/60 p-3 font-mono text-xs text-zinc-300 max-h-64 overflow-auto whitespace-pre-wrap break-all">
                  {scan.raw_output}
                </pre>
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
                {credResults
                  ? "Results from the credential wordlist test."
                  : credRunning
                    ? "Testing open services with the credential wordlist…"
                    : `Test ${openPorts.length} open service${openPorts.length === 1 ? "" : "s"} against the credential wordlist (configured in Settings).`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {credRunning ? (
                <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" /> Checking services… this can take a while.
                </div>
              ) : credResults ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {credResults.map((r) => (
                    <CredResultCard key={`${r.service}-${r.port}`} result={r} />
                  ))}
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={openPorts.length === 0}
                  onClick={() => runCredCheck(scan)}
                  className="gap-2"
                >
                  <KeyRound className="w-4 h-4" />
                  {openPorts.length === 0 ? "No open ports to test" : "Run credential check"}
                </Button>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function BatchScan() {
  const [batch, setBatch] = React.useState<{ batchId: string; total: number } | null>(null);
  const [progress, setProgress] = React.useState<{ done: number; failed: number }>({ done: 0, failed: 0 });
  const [watching, setWatching] = React.useState(false);

  const handleStarted = React.useCallback((batchId: string, total: number) => {
    setBatch({ batchId, total });
    setProgress({ done: 0, failed: 0 });
    setWatching(true);
  }, []);

  // The batch API streams per-scan output; we mirror progress by polling the
  // scans that belong to this batch (not globally across all batches).
  React.useEffect(() => {
    if (!batch || !watching) return;

    let cancelled = false;
    let attempts = 0;

    const tick = async () => {
      if (cancelled) return;
      attempts++;
      try {
        const res = await fetch(`/api/history?batch_id=${encodeURIComponent(batch.batchId)}&limit=200`);
        if (res.ok) {
          const data = await res.json();
          const batchScans = (data.scans ?? []) as ScanType[];
          const done = batchScans.filter((s) => s.status !== "running").length;
          const failed = batchScans.filter((s) => s.status === "error").length;
          setProgress({ done, failed });

          if (done >= batch.total || attempts >= 60) {
            setWatching(false);
            if (done >= batch.total) {
              toast.success("Batch finished", { description: `${done} scans completed` });
            }
            return;
          }
        }
      } catch {
        // transient — keep polling
      }
      setTimeout(tick, 2500);
    };

    tick();
    return () => {
      cancelled = true;
    };
  }, [batch, watching]);

  if (!batch) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Batch targets</CardTitle>
          <CardDescription>
            Paste a list of targets or upload a .txt file. Each target is scanned with
            throttled concurrency; results land in History as they finish.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BatchForm onBatchStarted={handleStarted} />
        </CardContent>
      </Card>
    );
  }

  const pct = batch.total > 0 ? Math.round((progress.done / batch.total) * 100) : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-400" /> Batch running
        </CardTitle>
        <CardDescription>
          {batch.total} targets queued · {progress.done} finished ({progress.failed} failed)
          {watching ? " · watching for updates…" : " · poll stopped"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
          <div
            className="h-full rounded-full bg-primary transition-all duration-500"
            style={{ width: `${Math.max(pct, 2)}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-mono">{pct}%</span>
          <Badge variant="outline" className="font-mono">
            {progress.done}/{batch.total}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          Individual scans appear in{" "}
          <a href="/history" className="text-primary hover:underline">
            History
          </a>{" "}
          as they complete.
        </p>
      </CardContent>
    </Card>
  );
}
