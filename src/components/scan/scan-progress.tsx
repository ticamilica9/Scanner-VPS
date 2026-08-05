"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Loader2, CircleCheck, CircleX, Terminal as TerminalIcon } from "lucide-react";

interface ScanProgressProps {
  scanId: string;
  onComplete?: (summary: unknown) => void;
  onError?: (message: string) => void;
  className?: string;
}

interface ProgressEvent {
  percent?: number;
  phase?: string;
}

function lineClass(line: string): string {
  const lower = line.toLowerCase();
  if (lower.includes("[warn]") || lower.includes("warning")) return "text-yellow-400";
  if (lower.includes("[error]") || lower.includes("error") || lower.includes("failed")) {
    return "text-red-400";
  }
  if (lower.includes("open")) return "text-emerald-300";
  return "text-zinc-300";
}

/**
 * Live terminal output for a scan via SSE (EventSource).
 */
export function ScanProgress({ scanId, onComplete, onError, className }: ScanProgressProps) {
  const [lines, setLines] = React.useState<string[]>([]);
  const [done, setDone] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [progress, setProgress] = React.useState<ProgressEvent | null>(null);
  const bottomRef = React.useRef<HTMLDivElement>(null);
  const onCompleteRef = React.useRef(onComplete);
  const onErrorRef = React.useRef(onError);
  onCompleteRef.current = onComplete;
  onErrorRef.current = onError;

  React.useEffect(() => {
    if (!scanId) return;

    const es = new EventSource(`/api/scan/stream/${scanId}`);

    es.onmessage = (event) => {
      let msg: { type: string; data: unknown };
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === "line") {
        setLines((prev) => [...prev, String(msg.data)]);
      } else if (msg.type === "progress") {
        const data = msg.data as ProgressEvent;
        if (typeof data?.percent === "number") setProgress(data);
      } else if (msg.type === "complete") {
        setDone(true);
        setProgress({ percent: 100 });
        es.close();
        onCompleteRef.current?.(msg.data);
      } else if (msg.type === "error") {
        setDone(true);
        setError(String(msg.data));
        es.close();
        onErrorRef.current?.(String(msg.data));
      }
    };

    es.onerror = () => {
      es.close();
      setDone(true);
      setError((prev) => prev ?? "Connection to scan stream lost.");
    };

    return () => es.close();
  }, [scanId]);

  // Auto-scroll to bottom as new lines arrive.
  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [lines]);

  const progressPercent = progress?.percent ?? 0;
  const showBar = !done || (done && !error && progressPercent < 100);

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 text-muted-foreground">
          <TerminalIcon className="w-4 h-4" />
          {error ? (
            <span className="text-red-400 font-medium">Scan failed</span>
          ) : done ? (
            <span className="text-emerald-400 font-medium flex items-center gap-1.5">
              <CircleCheck className="w-4 h-4" /> Scan complete
            </span>
          ) : (
            <span className="flex items-center gap-1.5">
              <Loader2 className="w-4 h-4 animate-spin text-blue-400" /> Scanning…{" "}
              <span className="font-mono text-xs text-muted-foreground">({scanId.slice(0, 8)})</span>
            </span>
          )}
        </span>
        <span className="font-mono text-xs text-muted-foreground">{lines.length} lines</span>
      </div>

      {showBar && (
        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-300",
              error ? "bg-red-500" : "bg-emerald-500",
              !progress?.percent && "animate-pulse"
            )}
            style={{ width: progressPercent > 0 ? `${progressPercent}%` : "35%" }}
          />
        </div>
      )}

      <div className="rounded-lg border border-border bg-black/60 overflow-hidden">
        <div className="flex items-center gap-1.5 px-3 py-2 border-b border-border/60">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
          <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/70" />
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/70" />
          <span className="ml-2 text-[11px] text-muted-foreground font-mono">nmap — live output</span>
        </div>
        <div className="max-h-72 overflow-y-auto p-3 font-mono text-xs leading-5">
          {lines.length === 0 && !done && (
            <p className="text-zinc-500 animate-pulse">Waiting for output…</p>
          )}
          {lines.map((line, i) => (
            <div key={i} className={cn("whitespace-pre-wrap break-all", lineClass(line))}>
              {line}
            </div>
          ))}
          {error && <div className="text-red-400 font-medium mt-1">✗ {error}</div>}
          {done && !error && (
            <div className="text-emerald-400 font-medium mt-1">✓ Scan finished.</div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>
    </div>
  );
}
