"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EnvFileViewer } from "@/components/env/env-file-viewer";
import { toast } from "sonner";
import { Search, Loader2, FolderSearch, KeyRound, ShieldAlert } from "lucide-react";
import type { EnvFinding } from "@/lib/types";

const TYPE_GROUPS: { key: EnvFinding["type"]; label: string; order: number }[] = [
  { key: "env-file", label: "Env files", order: 0 },
  { key: "config-file", label: "Config files", order: 1 },
  { key: "git-exposure", label: "Git exposure", order: 2 },
  { key: "directory-listing", label: "Directory listings", order: 3 },
  { key: "log-file", label: "Log files", order: 4 },
  { key: "backup", label: "Backups", order: 5 },
];

export default function EnvCrawlPage() {
  const [target, setTarget] = React.useState("");
  const [port, setPort] = React.useState("80");
  const [ssl, setSsl] = React.useState(false);
  const [findings, setFindings] = React.useState<EnvFinding[] | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleCrawl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target.trim()) {
      toast.error("Target is required");
      return;
    }

    setLoading(true);
    setError(null);
    setFindings(null);

    try {
      const res = await fetch("/api/env-crawl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip: target.trim(), port: Number(port) || 80, ssl }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Crawl failed (${res.status})`);
      }

      const data = await res.json();
      setFindings(data.findings ?? []);
      if (!data.findings?.length) {
        toast.info("Nothing found", { description: "No env, config, git or log exposures detected." });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      toast.error("Env crawl failed", { description: message });
    } finally {
      setLoading(false);
    }
  };

  const grouped = React.useMemo(() => {
    const groups = new Map<EnvFinding["type"], EnvFinding[]>();
    for (const f of findings ?? []) {
      const list = groups.get(f.type) ?? [];
      list.push(f);
      groups.set(f.type, list);
    }
    return [...TYPE_GROUPS]
      .filter((g) => groups.has(g.key))
      .sort((a, b) => a.order - b.order)
      .map((g) => ({ ...g, items: groups.get(g.key)! }));
  }, [findings]);

  const totalKeys = findings?.reduce((acc, f) => acc + (f.extracted_keys?.length ?? 0), 0) ?? 0;
  const criticalCount = findings?.filter((f) => f.risk === "critical").length ?? 0;

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Env File Crawler</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Probe a web server for exposed .env files, configs, git repositories, directory
          listings and log files.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <FolderSearch className="w-4 h-4" /> Target
          </CardTitle>
          <CardDescription>
            The crawler brute-forces ~70 well-known paths and inspects responses for leaks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCrawl} className="flex flex-col sm:flex-row items-end gap-3">
            <div className="flex-1">
              <label className="block text-sm font-medium mb-1.5" htmlFor="crawl-target">
                IP or domain
              </label>
              <Input
                id="crawl-target"
                placeholder="e.g. 192.168.1.10 or example.com"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="font-mono"
              />
            </div>
            <div className="w-28">
              <label className="block text-sm font-medium mb-1.5" htmlFor="crawl-port">
                Port
              </label>
              <Input
                id="crawl-port"
                type="number"
                min={1}
                max={65535}
                value={port}
                onChange={(e) => setPort(e.target.value)}
                className="font-mono"
              />
            </div>
            <label className="flex items-center gap-2 pb-2 cursor-pointer">
              <Switch checked={ssl} onCheckedChange={setSsl} />
              <span className="text-sm">HTTPS</span>
            </label>
            <Button type="submit" disabled={loading} className="gap-2">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              {loading ? "Crawling…" : "Crawl"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {loading && (
        <div className="space-y-2">
          <div className="h-8 w-56 rounded-md bg-muted/50 animate-pulse" />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 rounded-md bg-muted/50 animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <Card className="border-red-500/30">
          <CardContent className="p-4 text-sm text-red-400 font-mono">{error}</CardContent>
        </Card>
      )}

      {findings && !loading && findings.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center space-y-2">
            <FolderSearch className="w-8 h-8 mx-auto text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">No exposures detected.</p>
            <p className="text-xs text-muted-foreground/70">
              The target appears to be reasonably locked down on this port.
            </p>
          </CardContent>
        </Card>
      )}

      {findings && findings.length > 0 && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline" className="font-mono">{findings.length} findings</Badge>
            <Badge className="gap-1 bg-red-500/10 text-red-500 font-mono">
              <ShieldAlert className="w-3 h-3" /> {criticalCount} critical
            </Badge>
            <Badge className="gap-1 bg-amber-500/10 text-amber-500 font-mono">
              <KeyRound className="w-3 h-3" /> {totalKeys} key{totalKeys === 1 ? "" : "s"} extracted
            </Badge>
          </div>

          {grouped.map((group) => (
            <div key={group.key}>
              <h2 className="text-sm font-semibold text-muted-foreground mb-2 flex items-center gap-2">
                {group.label}
                <span className="font-mono text-xs text-muted-foreground/60">
                  ({group.items.length})
                </span>
              </h2>
              <div className="space-y-2">
                {group.items.map((f, i) => (
                  <EnvFileViewer key={`${f.url}-${i}`} finding={f} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
