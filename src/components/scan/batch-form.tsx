"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Layers, Loader2, Upload } from "lucide-react";

const PORT_RANGE_OPTIONS = [
  { value: "top-100", label: "Top 100 ports" },
  { value: "top-1000", label: "Top 1000 ports" },
  { value: "1-1000", label: "1 – 1000" },
  { value: "1-65535", label: "1 – 65535 (full)" },
];

interface BatchFormProps {
  onBatchStarted: (batchId: string, total: number) => void;
}

export function BatchForm({ onBatchStarted }: BatchFormProps) {
  const [targetsText, setTargetsText] = React.useState("");
  const [portRange, setPortRange] = React.useState("1-1000");
  const [maxConcurrent, setMaxConcurrent] = React.useState("3");
  const [submitting, setSubmitting] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const parseTargets = (text: string): string[] => {
    const seen = new Set<string>();
    return text
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
      .filter((l) => !seen.has(l) && !!seen.add(l));
  };

  const targets = parseTargets(targetsText);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      setTargetsText((prev) => (prev.trim() ? prev.trim() + "\n" : "") + text.trim());
      toast.success("File loaded", { description: `${file.name} — targets appended` });
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (targets.length === 0) {
      toast.error("No targets", { description: "Enter at least one IP or domain (one per line)." });
      return;
    }
    if (targets.length > 200) {
      toast.error("Too many targets", { description: "Batch scans are limited to 200 targets." });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/scan/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targets,
          name: `Batch — ${targets.length} targets`,
          portRange,
          maxConcurrent: Math.min(Number(maxConcurrent) || 3, 5),
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Batch failed (${res.status})`);
      }

      const data = await res.json();
      toast.success("Batch started", { description: `${data.total} targets queued` });
      onBatchStarted(data.batchId, data.total);
    } catch (err) {
      toast.error("Could not start batch", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Layers className="w-4 h-4" /> Targets
          </CardTitle>
          <CardDescription>
            One IP or domain per line. Max 200 targets. Lines starting with # are ignored.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            className="font-mono text-xs h-40"
            placeholder={"192.168.1.1\n192.168.1.2\nexample.com\n# comment lines are ignored"}
            value={targetsText}
            onChange={(e) => setTargetsText(e.target.value)}
          />
          <div className="flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="w-4 h-4" /> Upload .txt file
            </Button>
            <input ref={fileRef} type="file" accept=".txt,.csv" hidden onChange={handleFile} />
            <span className="text-xs text-muted-foreground font-mono">
              {targets.length} target{targets.length === 1 ? "" : "s"} parsed
            </span>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="block text-sm font-medium mb-1.5">Port range</label>
          <Select value={portRange} onValueChange={(v) => setPortRange(v ?? "1-1000")}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PORT_RANGE_OPTIONS.map((r) => (
                <SelectItem key={r.value} value={r.value}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1.5">Max concurrent scans</label>
          <Input
            type="number"
            min={1}
            max={5}
            value={maxConcurrent}
            onChange={(e) => setMaxConcurrent(e.target.value)}
          />
        </div>
      </div>

      <Button type="submit" disabled={submitting || targets.length === 0} className="gap-2">
        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
        {submitting ? "Starting batch…" : `Start batch (${targets.length})`}
      </Button>
    </form>
  );
}
