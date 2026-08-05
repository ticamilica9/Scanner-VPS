"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScanStatusBadge } from "@/components/shared/scan-status-badge";
import { toast } from "sonner";
import { cn, formatDate, formatDuration } from "@/lib/utils";
import {
  Eye,
  Trash2,
  FileJson,
  FileSpreadsheet,
  Loader2,
  History as HistoryIcon,
  Search,
  RefreshCw,
} from "lucide-react";
import type { Scan as ScanType } from "@/lib/types";

const PAGE_SIZE = 50;

export default function HistoryPage() {
  const router = useRouter();

  const [scans, setScans] = React.useState<ScanType[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [status, setStatus] = React.useState("all");
  const [scanType, setScanType] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [offset, setOffset] = React.useState(0);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [deleting, setDeleting] = React.useState(false);

  const loadScans = React.useCallback(
    async (nextOffset = 0, replace = true) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(nextOffset) });
        if (status !== "all") params.set("status", status);
        if (scanType !== "all") params.set("scan_type", scanType);

        const res = await fetch(`/api/history?${params}`);
        if (!res.ok) throw new Error(`Failed to load history (${res.status})`);
        const data = await res.json();
        setScans((prev) => (replace ? data.scans ?? [] : [...prev, ...(data.scans ?? [])]));
        setOffset(nextOffset);
      } catch (err) {
        toast.error("Could not load history", {
          description: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setLoading(false);
      }
    },
    [status, scanType]
  );

  React.useEffect(() => {
    loadScans(0, true);
  }, [loadScans]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return scans.filter((s) => {
      if (q && !s.target.toLowerCase().includes(q)) return false;
      if (dateFrom || dateTo) {
        const d = new Date(s.created_at);
        if (dateFrom && d < new Date(`${dateFrom}T00:00:00`)) return false;
        if (dateTo) {
          const end = new Date(`${dateTo}T23:59:59`);
          if (d > end) return false;
        }
      }
      return true;
    });
  }, [scans, search, dateFrom, dateTo]);

  const parseCount = (json: string | null, state?: string) => {
    if (!json) return 0;
    try {
      const arr = JSON.parse(json) as { state?: string }[];
      return state ? arr.filter((p) => p.state === state).length : arr.length;
    } catch {
      return 0;
    }
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    if (selected.size === filtered.length) setSelected(new Set());
    else setSelected(new Set(filtered.map((s) => s.id)));
  };

  const bulkDelete = async () => {
    const ids = [...selected];
    if (ids.length === 0) return;
    if (!confirm(`Delete ${ids.length} scan record${ids.length === 1 ? "" : "s"}?`)) return;
    setDeleting(true);
    try {
      await Promise.all(ids.map((id) => fetch(`/api/scan/${id}`, { method: "DELETE" })));
      toast.success(`Deleted ${ids.length} scan${ids.length === 1 ? "" : "s"}`);
      setSelected(new Set());
      loadScans(offset, true);
    } catch {
      toast.error("Some deletions failed");
    } finally {
      setDeleting(false);
    }
  };

  const exportIds = (ids: string[]) => ids.join(",");
  const selectedExport = exportIds([...selected]);

  const resetFilters = () => {
    setStatus("all");
    setScanType("all");
    setSearch("");
    setDateFrom("");
    setDateTo("");
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Scan History</h1>
          <p className="text-muted-foreground text-sm mt-1">
            All scans, persisted locally in SQLite.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => loadScans(0, true)} className="gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Search className="w-4 h-4" /> Filters
          </CardTitle>
          <CardDescription>Search by IP/domain, filter by status and type, or by date range.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-1">
              <label className="block text-sm font-medium mb-1.5">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  className="pl-9 font-mono"
                  placeholder="IP or domain"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Status</label>
              <Select value={status} onValueChange={(v) => setStatus(v ?? "all")}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="running">Running</SelectItem>
                  <SelectItem value="done">Complete</SelectItem>
                  <SelectItem value="error">Error</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Type</label>
              <Select value={scanType} onValueChange={(v) => setScanType(v ?? "all")}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="single">Single</SelectItem>
                  <SelectItem value="batch">Batch</SelectItem>
                  <SelectItem value="discovery">Discovery</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">From</label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">To</label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bulk actions */}
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
          <span className="text-sm font-medium">
            {selected.size} selected
          </span>
          <div className="flex gap-2">
            <a
              href={`/api/export/json?ids=${selectedExport}`}
              download
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
            >
              <FileJson className="w-4 h-4" /> Export JSON
            </a>
            <a
              href={`/api/export/csv?ids=${selectedExport}`}
              download
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
            >
              <FileSpreadsheet className="w-4 h-4" /> Export CSV
            </a>
            <Button
              variant="outline"
              size="sm"
              onClick={bulkDelete}
              disabled={deleting}
              className="gap-1.5 text-red-400 hover:text-red-400"
            >
              {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              Delete
            </Button>
          </div>
        </div>
      )}

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-12 rounded-md bg-muted/50 animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-14 text-center">
              <HistoryIcon className="w-8 h-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                {scans.length === 0 ? "No scans yet. Run one from the Scanner page." : "No scans match the current filters."}
              </p>
              {scans.length > 0 && (
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  Reset filters
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">
                        <input
                          type="checkbox"
                          aria-label="Select all"
                          checked={selected.size === filtered.length && filtered.length > 0}
                          onChange={selectAll}
                          className="accent-primary"
                        />
                      </TableHead>
                      <TableHead>Target</TableHead>
                      <TableHead className="hidden md:table-cell">Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="hidden sm:table-cell">Ports</TableHead>
                      <TableHead className="hidden sm:table-cell">Risks</TableHead>
                      <TableHead className="hidden lg:table-cell">Duration</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((scan) => {
                      const openPorts = parseCount(scan.ports_json, "open");
                      const risks = JSON.parse(scan.risks_json ?? "[]") as { level: string }[];
                      const critical = risks.filter((r) => r.level === "critical").length;
                      return (
                        <TableRow key={scan.id} className={selected.has(scan.id) ? "bg-primary/5" : undefined}>
                          <TableCell>
                            <input
                              type="checkbox"
                              aria-label={`Select ${scan.target}`}
                              checked={selected.has(scan.id)}
                              onChange={() => toggleSelect(scan.id)}
                              className="accent-primary"
                            />
                          </TableCell>
                          <TableCell>
                            <Link href={`/scan/${scan.id}`} className="font-mono text-sm font-medium hover:text-primary hover:underline">
                              {scan.target}
                            </Link>
                            <p className="text-xs text-muted-foreground font-mono">{scan.port_range}</p>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            <Badge variant="outline" className="font-mono text-[11px] capitalize">
                              {scan.scan_type}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <ScanStatusBadge status={scan.status} />
                          </TableCell>
                          <TableCell className="hidden sm:table-cell font-mono text-sm">
                            {openPorts}
                          </TableCell>
                          <TableCell className="hidden sm:table-cell">
                            {critical > 0 ? (
                              <Badge className="bg-red-500/10 text-red-500 font-mono">{critical}</Badge>
                            ) : (
                              <span className="text-muted-foreground/50">—</span>
                            )}
                          </TableCell>
                          <TableCell className="hidden lg:table-cell text-muted-foreground text-sm">
                            {formatDuration(scan.duration_ms)}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                            {formatDate(scan.created_at)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center justify-end gap-1">
                              <Link
                                href={`/scan/${scan.id}`}
                                title="View"
                                className={buttonVariants({ variant: "ghost", size: "icon" })}
                              >
                                <Eye className="w-4 h-4" />
                              </Link>
                              <a
                                href={`/api/export/json?ids=${scan.id}`}
                                download
                                title="Export JSON"
                                className={buttonVariants({ variant: "ghost", size: "icon" })}
                              >
                                <FileJson className="w-4 h-4" />
                              </a>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-400"
                                title="Delete"
                                onClick={async () => {
                                  if (!confirm(`Delete scan of ${scan.target}?`)) return;
                                  try {
                                    await fetch(`/api/scan/${scan.id}`, { method: "DELETE" });
                                    toast.success("Scan deleted");
                                    setSelected((prev) => {
                                      const next = new Set(prev);
                                      next.delete(scan.id);
                                      return next;
                                    });
                                    loadScans(offset, true);
                                  } catch {
                                    toast.error("Delete failed");
                                  }
                                }}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {scans.length >= PAGE_SIZE && (
                <div className="p-3 border-t border-border flex justify-center">
                  <Button variant="outline" size="sm" onClick={() => loadScans(offset + PAGE_SIZE, false)} disabled={loading}>
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Load more"}
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
