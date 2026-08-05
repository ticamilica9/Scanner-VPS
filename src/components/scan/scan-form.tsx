"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
import { TargetInput } from "@/components/shared/target-input";
import { toast } from "sonner";
import { Play, Loader2, KeyRound } from "lucide-react";

export const PORT_RANGES = [
  { value: "top-100", label: "Top 100 ports" },
  { value: "top-1000", label: "Top 1000 ports" },
  { value: "1-1000", label: "1 – 1000" },
  { value: "1-65535", label: "1 – 65535 (full)" },
  { value: "custom", label: "Custom…" },
];

const SPEEDS = [
  { value: "T1", label: "T1 — Sneaky (slow)" },
  { value: "T2", label: "T2 — Polite" },
  { value: "T3", label: "T3 — Normal" },
  { value: "T4", label: "T4 — Aggressive (default)" },
  { value: "T5", label: "T5 — Insane" },
];

const SCAN_TYPES = [
  { value: "tcp", label: "TCP (SYN)" },
  { value: "udp", label: "UDP" },
  { value: "both", label: "TCP + UDP" },
];

interface ScanFormProps {
  onScanStarted: (scanId: string, options: { credCheck: boolean }) => void;
}

export function ScanForm({ onScanStarted }: ScanFormProps) {
  const [target, setTarget] = React.useState("");
  const [portRange, setPortRange] = React.useState("1-1000");
  const [customRange, setCustomRange] = React.useState("");
  const [speed, setSpeed] = React.useState("T4");
  const [scanType, setScanType] = React.useState("tcp");
  const [osDetection, setOsDetection] = React.useState(false);
  const [versionDetection, setVersionDetection] = React.useState(true);
  const [scriptScan, setScriptScan] = React.useState(false);
  const [credCheck, setCredCheck] = React.useState(false);
  const [wordlist, setWordlist] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target.trim()) {
      toast.error("Target is required", { description: "Enter an IP address or domain." });
      return;
    }

    const finalRange = portRange === "custom" ? customRange.trim() : portRange;
    if (portRange === "custom" && !finalRange) {
      toast.error("Custom port range is empty", { description: "e.g. 22,80,443 or 8000-9000" });
      return;
    }

    setSubmitting(true);
    try {
      // Persist custom wordlist so the credential-check API can use it.
      if (credCheck && wordlist.trim()) {
        await fetch("/api/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: "wordlist_custom", value: wordlist.trim() }),
        }).catch(() => undefined);
      }

      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: target.trim(),
          portRange: finalRange,
          scanType,
          speed,
          osDetection,
          versionDetection,
          scriptScan,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Scan failed (${res.status})`);
      }

      const data = await res.json();
      toast.success("Scan started", { description: `${target.trim()} — ${finalRange}` });
      onScanStarted(data.id, { credCheck });
    } catch (err) {
      toast.error("Could not start scan", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <TargetInput
          label="Target"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="IP or domain (e.g. 192.168.1.1 or example.com)"
        />
        <div>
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
          {portRange === "custom" && (
            <Input
              className="mt-2 font-mono"
              placeholder="22,80,443 or 8000-9000"
              value={customRange}
              onChange={(e) => setCustomRange(e.target.value)}
            />
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="block text-sm font-medium mb-1.5">Speed template</label>
          <Select value={speed} onValueChange={(v) => setSpeed(v ?? "T4")}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SPEEDS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1.5">Scan type</label>
          <Select value={scanType} onValueChange={(v) => setScanType(v ?? "tcp")}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SCAN_TYPES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3 cursor-pointer">
          <span className="text-sm">
            <span className="font-medium block">OS detection</span>
            <span className="text-xs text-muted-foreground">-O, requires privileges</span>
          </span>
          <Switch checked={osDetection} onCheckedChange={setOsDetection} />
        </label>
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3 cursor-pointer">
          <span className="text-sm">
            <span className="font-medium block">Version detection</span>
            <span className="text-xs text-muted-foreground">-sV service versions</span>
          </span>
          <Switch checked={versionDetection} onCheckedChange={setVersionDetection} />
        </label>
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3 cursor-pointer">
          <span className="text-sm">
            <span className="font-medium block">Script scan</span>
            <span className="text-xs text-muted-foreground">--script default</span>
          </span>
          <Switch checked={scriptScan} onCheckedChange={setScriptScan} />
        </label>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <KeyRound className="w-4 h-4" /> Credential check
            </CardTitle>
            <Switch checked={credCheck} onCheckedChange={setCredCheck} />
          </div>
          <CardDescription>
            After the scan, test open services against a small credential wordlist
            (SSH, MySQL, PostgreSQL, Redis, FTP, HTTP Basic).
          </CardDescription>
        </CardHeader>
        {credCheck && (
          <CardContent>
            <label htmlFor="wordlist" className="block text-sm font-medium">
              Custom wordlist <span className="text-muted-foreground font-normal">(user:pass per line, saved to settings)</span>
            </label>
            <Textarea
              id="wordlist"
              className="mt-1.5 font-mono text-xs h-24"
              placeholder={"root:password\nadmin:admin\npi:raspberry"}
              value={wordlist}
              onChange={(e) => setWordlist(e.target.value)}
            />
          </CardContent>
        )}
      </Card>

      <Button type="submit" disabled={submitting} className="w-full sm:w-auto gap-2">
        {submitting ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Play className="w-4 h-4" />
        )}
        {submitting ? "Starting scan…" : "Start scan"}
      </Button>
    </form>
  );
}
