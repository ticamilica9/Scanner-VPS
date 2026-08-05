"use client";
import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DiscoverControls, type DiscoverConfig } from "@/components/discover/discover-controls";
import { DiscoverCard, type DiscoveredHost } from "@/components/discover/discover-card";
import { toast } from "sonner";
import { Globe, Loader2, CircleCheck, CircleX, Filter } from "lucide-react";
import { cn } from "@/lib/utils";

const FILTERS: { value: string; label: string }[] = [
  { value: "all", label: "All" },
  { value: "web_server", label: "Web Server" },
  { value: "database", label: "Database" },
  { value: "ssh_only", label: "SSH Only" },
  { value: "admin_panel", label: "Admin Panel" },
  { value: "ai_service", label: "AI Service" },
  { value: "unknown", label: "Unknown" },
];

interface DiscoverLine {
  id: string;
  ip: string;
  port: number;
  service: string;
  classification: string;
  tags: string[];
}

export default function DiscoverPage() {
  const [running, setRunning] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [totalFound, setTotalFound] = React.useState(0);
  const [hosts, setHosts] = React.useState<DiscoveredHost[]>([]);
  const [filter, setFilter] = React.useState("all");
  const [ipCount, setIpCount] = React.useState(0);

  const handleStart = async (config: DiscoverConfig) => {
    setRunning(true);
    setDone(false);
    setError(null);
    setHosts([]);
    setTotalFound(0);
    setIpCount(config.count);

    let scanId: string;
    try {
      const res = await fetch("/api/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          count: config.count,
          provider: config.providers.length > 0 ? config.providers[0] : "all",
          ports: config.ports,
          rate: config.rate,
          throttleMax: config.throttleMax,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Discovery failed (${res.status})`);
      }
      const data = await res.json();
      scanId = data.scanId;
    } catch (err) {
      setRunning(false);
      setError(err instanceof Error ? err.message : String(err));
      toast.error("Could not start discovery", {
        description: err instanceof Error ? err.message : String(err),
      });
      return;
    }

    const es = new EventSource(`/api/discover/stream?scanId=${scanId}`);

    es.onmessage = (event) => {
      let msg: { type: string; data: unknown };
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === "line") {
        let item: DiscoverLine;
        try {
          item = JSON.parse(String(msg.data));
        } catch {
          return;
        }
        setHosts((prev) => {
          const existing = prev.find((h) => h.ip === item.ip);
          if (existing) {
            const hasPort = existing.ports.some((p) => p.port === item.port);
            if (hasPort) return prev;
            return prev.map((h) =>
              h.ip === item.ip
                ? { ...h, ports: [...h.ports, { port: item.port, service: item.service ?? "" }] }
                : h
            );
          }
          return [
            ...prev,
            {
              ip: item.ip,
              classification: item.classification,
              tags: item.tags ?? [],
              ports: [{ port: item.port, service: item.service ?? "" }],
            },
          ];
        });
      } else if (msg.type === "complete") {
        const summary = (msg.data ?? {}) as { total?: number };
        setTotalFound(summary.total ?? 0);
        setDone(true);
        es.close();
        setRunning(false);
        toast.success("Discovery finished", {
          description: `${summary.total ?? 0} hosts found with open ports`,
        });
      } else if (msg.type === "error") {
        setError(String(msg.data));
        setDone(true);
        es.close();
        setRunning(false);
      }
    };

    es.onerror = () => {
      es.close();
      setRunning(false);
      setDone((d) => {
        if (!d) setError("Connection to discovery stream lost.");
        return d;
      });
    };
  };

  const filtered = filter === "all" ? hosts : hosts.filter((h) => h.classification === filter);
  const counts = hosts.reduce<Record<string, number>>((acc, h) => {
    acc[h.classification] = (acc[h.classification] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Internet Discovery</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Generate random IPs inside cloud-provider ranges and find live hosts with open ports.
        </p>
      </div>

      <DiscoverControls onStart={handleStart} busy={running} />

      {(running || done || error) && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              {running ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-blue-400" /> Discovering…
                </>
              ) : error ? (
                <>
                  <CircleX className="w-4 h-4 text-red-500" /> Discovery failed
                </>
              ) : (
                <>
                  <CircleCheck className="w-4 h-4 text-emerald-500" /> Discovery finished
                </>
              )}
            </CardTitle>
            <CardDescription>
              {running
                ? `${ipCount} IPs in flight — new hosts appear live below.`
                : error
                  ? error
                  : `${totalFound} host${totalFound === 1 ? "" : "s"} with open ports from ${ipCount} IPs.`}
            </CardDescription>
          </CardHeader>

          {hosts.length > 0 && (
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1 text-xs text-muted-foreground mr-1">
                  <Filter className="w-3.5 h-3.5" /> Filter:
                </span>
                {FILTERS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setFilter(f.value)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs transition-colors",
                      filter === f.value
                        ? "border-primary bg-primary/10 text-primary font-medium"
                        : "border-input text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                  >
                    {f.label}
                    {counts[f.value] ? (
                      <span className="ml-1.5 font-mono text-[10px] opacity-70">{counts[f.value]}</span>
                    ) : null}
                  </button>
                ))}
              </div>

              {filtered.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  No hosts match this classification yet.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {filtered.map((host) => (
                    <DiscoverCard key={host.ip} host={host} />
                  ))}
                </div>
              )}
            </CardContent>
          )}

          {hosts.length === 0 && !running && (
            <CardContent>
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <Globe className="w-8 h-8 text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground">
                  {error
                    ? "No hosts found before the stream failed."
                    : "No hosts with open ports found. Try a different provider or more IPs."}
                </p>
              </div>
            </CardContent>
          )}
        </Card>
      )}

      {!running && !done && !error && (
        <Card>
          <CardContent className="py-10 flex flex-col items-center gap-2 text-center">
            <Globe className="w-8 h-8 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">
              Configure the discovery above and press <span className="font-medium text-foreground">Start discovery</span>.
            </p>
            <p className="text-xs text-muted-foreground/70 max-w-md">
              Hosts with open ports stream in as cards. Use the filter chips to focus on
              web servers, databases, admin panels or AI services.
            </p>
            <Badge variant="outline" className="mt-1 text-[11px] text-muted-foreground">
              masscan recommended — falls back to nmap if unavailable
            </Badge>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
