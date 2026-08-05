"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatsCard } from "@/components/shared/stats-card";
import { TargetInput } from "@/components/shared/target-input";
import { ScanStatusBadge } from "@/components/shared/scan-status-badge";
import { toast } from "sonner";
import { Scan, Globe, ShieldAlert, Activity, Github, Loader2, ArrowRight, ChevronRight } from "lucide-react";
import { formatDate } from "@/lib/utils";
import type { GitHubScanStats, Scan as ScanType } from "@/lib/types";

const PORT_RANGES = [
  { value: "top-100", label: "Top 100" },
  { value: "top-1000", label: "Top 1000" },
  { value: "1-1000", label: "1 – 1000" },
  { value: "1-65535", label: "Full range" },
];

export default function HomePage() {
  const router = useRouter();
  const [stats, setStats] = React.useState<{ totalScans: number; totalDiscoveries: number; criticalRisks: number } | null>(null);
  const [githubStats, setGithubStats] = React.useState<GitHubScanStats | null>(null);
  const [recent, setRecent] = React.useState<ScanType[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [target, setTarget] = React.useState("");
  const [portRange, setPortRange] = React.useState("1-1000");
  const [starting, setStarting] = React.useState(false);

  const loadData = React.useCallback(async () => {
    try {
      const [statsRes, historyRes, githubRes] = await Promise.all([
        fetch("/api/stats"),
        fetch("/api/history?limit=10"),
        fetch("/api/github-scan/stats"),
      ]);
      if (statsRes.ok) setStats(await statsRes.json());
      if (historyRes.ok) {
        const data = await historyRes.json();
        setRecent(data.scans ?? []);
      }
      if (githubRes.ok) {
        const data = await githubRes.json();
        setGithubStats(data.stats ?? null);
      }
    } catch {
      toast.error("Failed to load dashboard data");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const handleQuickScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target.trim()) {
      toast.error("Target is required");
      return;
    }
    setStarting(true);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: target.trim(), portRange }),
      });
      if (!res.ok) throw new Error("Scan failed to start");
      const data = await res.json();
      router.push(`/scan/${data.id}`);
    } catch (err) {
      toast.error("Could not start scan", {
        description: err instanceof Error ? err.message : String(err),
      });
      setStarting(false);
    }
  };

  return (
    <div className="space-y-8 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Network scanning, AI API discovery and credential auditing — for your own servers only.
        </p>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard
          icon={<Activity className="w-5 h-5" />}
          label="Total Scans"
          value={loading ? "—" : (stats?.totalScans ?? 0)}
          trend="All scan types"
        />
        <StatsCard
          icon={<Globe className="w-5 h-5" />}
          label="Discoveries"
          value={loading ? "—" : (stats?.totalDiscoveries ?? 0)}
          trend="Internet discoveries"
        />
        <StatsCard
          icon={<ShieldAlert className="w-5 h-5" />}
          label="Critical Risks"
          value={loading ? "—" : (stats?.criticalRisks ?? 0)}
          trend="Require attention"
        />
        <StatsCard
          icon={<Github className="w-5 h-5" />}
          label="GitHub Keys Found"
          value={loading ? "—" : (githubStats?.keys_found ?? 0)}
          trend={
            githubStats && githubStats.keys_found > 0
              ? `${githubStats.active} active · ${githubStats.repos_scanned} repos${githubStats.running ? " · live" : ""}`
              : "Run a GitHub live scan"
          }
        />
      </div>

      {/* Quick scan */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Scan className="w-4 h-4" /> Quick scan
          </CardTitle>
          <CardDescription>Start a scan immediately with default settings, or use the full scanner for advanced options.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleQuickScan} className="flex flex-col sm:flex-row gap-3">
            <TargetInput
              label="Target"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="flex-1"
            />
            <div className="sm:w-48">
              <label className="block text-sm font-medium mb-1.5">Port range</label>
              <Select value={portRange} onValueChange={(v) => setPortRange(v ?? "1-1000")}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PORT_RANGES.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              type="submit"
              disabled={starting}
              className="sm:self-end gap-2"
            >
              {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              Scan
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Recent scans */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Recent scans</CardTitle>
            <CardDescription>Your latest activity</CardDescription>
          </div>
          <Link
            href="/history"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "gap-1")}
          >
            View all <ChevronRight className="w-4 h-4" />
          </Link>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-11 rounded-md bg-muted/50 animate-pulse" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <Scan className="w-8 h-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">No scans yet.</p>
              <p className="text-xs text-muted-foreground/70">
                Run your first scan with the quick form above.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {recent.map((scan) => {
                const openPorts = scan.ports_json ? JSON.parse(scan.ports_json).filter((p: { state: string }) => p.state === "open") : [];
                return (
                  <Link
                    key={scan.id}
                    href={`/scan/${scan.id}`}
                    className="flex items-center justify-between gap-4 py-3 px-2 -mx-2 rounded-md hover:bg-accent/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-medium truncate">{scan.target}</p>
                      <p className="text-xs text-muted-foreground">
                        {scan.port_range} · {formatDate(scan.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline text-xs text-muted-foreground font-mono">
                        {openPorts.length} open
                      </span>
                      <ScanStatusBadge status={scan.status} />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
