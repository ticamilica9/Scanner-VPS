"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProviderSelector } from "@/components/shared/provider-selector";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Radar, Loader2 } from "lucide-react";

export interface DiscoverConfig {
  count: number;
  providers: string[];
  ports: string;
  rate: number;
  throttleMax: number;
}

const DEFAULT_PORTS = "22,80,443,3306,5432,6379,27017,8080,8443,11434,8000,3000,8188";

interface DiscoverControlsProps {
  onStart: (config: DiscoverConfig) => void;
  busy: boolean;
}

export function DiscoverControls({ onStart, busy }: DiscoverControlsProps) {
  const [count, setCount] = React.useState(100);
  const [providers, setProviders] = React.useState<string[]>([]);
  const [ports, setPorts] = React.useState(DEFAULT_PORTS);
  const [rate, setRate] = React.useState("1000");
  const [throttleMax, setThrottleMax] = React.useState("10");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPorts = ports
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean)
      .join(",");
    if (!cleanedPorts) {
      toast.error("Ports are required", { description: "Comma-separated list, e.g. 22,80,443" });
      return;
    }
    onStart({
      count,
      providers,
      ports: cleanedPorts,
      rate: Math.max(100, Math.min(5000, Number(rate) || 1000)),
      throttleMax: Math.max(1, Math.min(50, Number(throttleMax) || 10)),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Radar className="w-4 h-4" /> Discovery configuration
          </CardTitle>
          <CardDescription>
            Random IPs are generated inside provider ranges and probed with masscan
            (falls back gracefully if not installed). Only audit ranges you are authorized to test.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-medium" htmlFor="ip-count">
                IP count
              </label>
              <span className="font-mono text-sm text-primary">{count}</span>
            </div>
            <input
              id="ip-count"
              type="range"
              min={10}
              max={500}
              step={10}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full accent-primary"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>10</span>
              <span>500</span>
            </div>
          </div>

          <ProviderSelector value={providers} onChange={setProviders} />

          <div className="grid gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-1.5" htmlFor="ports">
                Ports
              </label>
              <Input
                id="ports"
                className="font-mono"
                value={ports}
                onChange={(e) => setPorts(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="rate">
                Masscan rate (pkts/s)
              </label>
              <Input
                id="rate"
                type="number"
                min={100}
                max={5000}
                step={100}
                value={rate}
                onChange={(e) => setRate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-40">
              <label className="block text-sm font-medium mb-1.5" htmlFor="throttle">
                Throttle (req/s)
              </label>
              <Input
                id="throttle"
                type="number"
                min={1}
                max={50}
                value={throttleMax}
                onChange={(e) => setThrottleMax(e.target.value)}
              />
            </div>
            <p className="text-xs text-muted-foreground pt-5">
              Controls how aggressively follow-up probes run. Keep it low to be polite.
            </p>
          </div>
        </CardContent>
      </Card>

      <Button type="submit" disabled={busy} className="gap-2">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radar className="w-4 h-4" />}
        {busy ? "Discovering…" : "Start discovery"}
      </Button>
    </form>
  );
}
