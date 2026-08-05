"use client";
import * as React from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { RiskBadge } from "@/components/shared/risk-badge";
import type { DiscoveredPort, Risk } from "@/lib/types";
import { ArrowUpDown, ArrowUp, ArrowDown, Server, ShieldAlert } from "lucide-react";

type SortKey = "port" | "state" | "service" | "risk";
type SortDir = "asc" | "desc";

const RISK_ORDER: Record<Risk["level"], number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  info: 1,
};

function highestRiskForPort(port: number, risks: Risk[]): Risk | undefined {
  const matches = risks.filter((r) => r.port === port);
  if (matches.length === 0) return undefined;
  return matches.reduce((best, r) =>
    RISK_ORDER[r.level] > RISK_ORDER[best.level] ? r : best
  );
}

interface PortTableProps {
  ports: DiscoveredPort[];
  risks?: Risk[];
  className?: string;
}

export function PortTable({ ports, risks = [], className }: PortTableProps) {
  const [sortKey, setSortKey] = React.useState<SortKey>("port");
  const [sortDir, setSortDir] = React.useState<SortDir>("asc");

  const openPorts = ports.filter((p) => p.state === "open");
  const criticalCount = risks.filter((r) => r.level === "critical").length;

  const sorted = React.useMemo(() => {
    const rows = [...ports];
    const dir = sortDir === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      switch (sortKey) {
        case "port":
          return (a.port - b.port) * dir;
        case "state":
          return a.state.localeCompare(b.state) * dir;
        case "service":
          return a.service.localeCompare(b.service) * dir;
        case "risk": {
          const ra = RISK_ORDER[highestRiskForPort(a.port, risks)?.level ?? "info"] ?? 0;
          const rb = RISK_ORDER[highestRiskForPort(b.port, risks)?.level ?? "info"] ?? 0;
          return (ra - rb) * dir;
        }
      }
    });
    return rows;
  }, [ports, risks, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const SortIcon = ({ column }: { column: SortKey }) => {
    if (sortKey !== column) return <ArrowUpDown className="w-3 h-3 opacity-50" />;
    return sortDir === "asc" ? (
      <ArrowUp className="w-3 h-3 text-primary" />
    ) : (
      <ArrowDown className="w-3 h-3 text-primary" />
    );
  };

  if (ports.length === 0) {
    return (
      <div className={`flex flex-col items-center justify-center gap-2 py-12 text-center ${className ?? ""}`}>
        <Server className="w-8 h-8 text-muted-foreground/50" />
        <p className="text-sm text-muted-foreground">No ports detected for this target.</p>
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="flex items-center gap-3 mb-3 text-xs text-muted-foreground">
        <Badge variant="outline" className="font-mono">
          {openPorts.length} open
        </Badge>
        <Badge variant="outline" className="font-mono">
          {ports.length} total
        </Badge>
        {criticalCount > 0 && (
          <Badge className="bg-red-500/10 text-red-500 gap-1">
            <ShieldAlert className="w-3 h-3" />
            {criticalCount} critical risk{criticalCount > 1 ? "s" : ""}
          </Badge>
        )}
      </div>

      <div className="rounded-lg border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <button onClick={() => toggleSort("port")} className="flex items-center gap-1 uppercase">
                  Port <SortIcon column="port" />
                </button>
              </TableHead>
              <TableHead>
                <button onClick={() => toggleSort("state")} className="flex items-center gap-1 uppercase">
                  State <SortIcon column="state" />
                </button>
              </TableHead>
              <TableHead>
                <button onClick={() => toggleSort("service")} className="flex items-center gap-1 uppercase">
                  Service <SortIcon column="service" />
                </button>
              </TableHead>
              <TableHead className="hidden md:table-cell">Version</TableHead>
              <TableHead>
                <button onClick={() => toggleSort("risk")} className="flex items-center gap-1 uppercase">
                  Risk <SortIcon column="risk" />
                </button>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((p) => {
              const risk = highestRiskForPort(p.port, risks);
              return (
                <TableRow key={`${p.port}-${p.service}`}>
                  <TableCell className="font-mono font-medium">{p.port}</TableCell>
                  <TableCell>
                    <span
                      className={
                        p.state === "open"
                          ? "text-emerald-400"
                          : p.state === "closed"
                            ? "text-zinc-500"
                            : "text-yellow-500"
                      }
                    >
                      {p.state}
                    </span>
                  </TableCell>
                  <TableCell className="font-medium">{p.service || "unknown"}</TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground max-w-52 truncate">
                    {p.version || "—"}
                  </TableCell>
                  <TableCell>
                    {risk ? (
                      <RiskBadge level={risk.level} label={risk.level} />
                    ) : (
                      <RiskBadge level="info" label="info" />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
