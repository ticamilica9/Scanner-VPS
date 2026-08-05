"use client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RiskBadge, type RiskLevel } from "@/components/shared/risk-badge";
import { Globe, Server } from "lucide-react";

export interface DiscoveredHost {
  ip: string;
  classification: string;
  tags: string[];
  ports: { port: number; service: string }[];
}

const CLASSIFICATION_META: Record<string, { label: string; className: string }> = {
  web_server: { label: "Web Server", className: "bg-blue-500/10 text-blue-400" },
  database: { label: "Database", className: "bg-amber-500/10 text-amber-500" },
  ssh_only: { label: "SSH Only", className: "bg-emerald-500/10 text-emerald-500" },
  admin_panel: { label: "Admin Panel", className: "bg-red-500/10 text-red-500" },
  ai_service: { label: "AI Service", className: "bg-purple-500/10 text-purple-400" },
  iot_device: { label: "IoT Device", className: "bg-cyan-500/10 text-cyan-400" },
  unknown: { label: "Unknown", className: "bg-zinc-500/10 text-zinc-400" },
};

// Known high-risk ports surfaced during discovery.
const PORT_RISKS: Record<number, { level: RiskLevel; label: string }> = {
  23: { level: "critical", label: "telnet" },
  6379: { level: "critical", label: "redis" },
  27017: { level: "critical", label: "mongodb" },
  11434: { level: "critical", label: "ollama" },
  3000: { level: "critical", label: "open-webui" },
  3306: { level: "high", label: "mysql" },
  5432: { level: "high", label: "postgres" },
  9200: { level: "high", label: "elasticsearch" },
  8000: { level: "high", label: "vllm" },
  11211: { level: "high", label: "memcached" },
  21: { level: "medium", label: "ftp" },
  3389: { level: "medium", label: "rdp" },
  8188: { level: "medium", label: "comfyui" },
  22: { level: "low", label: "ssh" },
};

export function DiscoverCard({ host }: { host: DiscoveredHost }) {
  const meta = CLASSIFICATION_META[host.classification] ?? CLASSIFICATION_META.unknown;
  const seenRisks = new Set<string>();
  const risks = host.ports
    .map((p) => PORT_RISKS[p.port])
    .filter((r): r is { level: RiskLevel; label: string } => r !== undefined)
    .filter((r) => {
      if (seenRisks.has(r.label)) return false;
      seenRisks.add(r.label);
      return true;
    })
    .slice(0, 4);

  return (
    <Card className="h-full hover:border-primary/40 transition-colors">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="w-4 h-4 shrink-0 text-muted-foreground" />
            <span className="font-mono font-semibold truncate">{host.ip}</span>
          </div>
          <Badge className={meta.className + " shrink-0"}>{meta.label}</Badge>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {host.tags.map((tag) => (
            <Badge key={tag} variant="outline" className="text-[11px] text-muted-foreground">
              {tag}
            </Badge>
          ))}
          {host.tags.length === 0 && (
            <span className="text-xs text-muted-foreground/60">no tags</span>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {host.ports.map((p) => (
            <span
              key={`${p.port}-${p.service}`}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-xs"
            >
              <Server className="w-3 h-3 text-muted-foreground" />
              {p.port}
              {p.service ? <span className="text-muted-foreground">/{p.service}</span> : null}
            </span>
          ))}
        </div>

        {risks.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border/60">
            {risks.map((r) => (
              <RiskBadge key={r.label} level={r.level} label={r.label} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
