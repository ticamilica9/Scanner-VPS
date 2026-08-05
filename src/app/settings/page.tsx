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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import {
  KeyRound,
  Save,
  Loader2,
  ScanLine,
  Cpu,
  FileText,
  ShieldCheck,
  Github,
} from "lucide-react";

const PORT_RANGE_OPTIONS = [
  { value: "top-100", label: "Top 100 ports" },
  { value: "top-1000", label: "Top 1000 ports" },
  { value: "1-1000", label: "1 – 1000" },
  { value: "1-65535", label: "1 – 65535 (full)" },
];

interface SettingsState {
  shodan_api_key: string;
  github_token: string;
  default_port_range: string;
  throttle_max_per_second: string;
  throttle_max_concurrent: string;
  ai_discovery_enabled: boolean;
  wordlist_custom: string;
}

const EMPTY: SettingsState = {
  shodan_api_key: "",
  github_token: "",
  default_port_range: "1-1000",
  throttle_max_per_second: "10",
  throttle_max_concurrent: "5",
  ai_discovery_enabled: true,
  wordlist_custom: "",
};

export default function SettingsPage() {
  const [settings, setSettings] = React.useState<SettingsState>(EMPTY);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState<{ key: string; value: string | boolean } | null>(null);
  const [acknowledged, setAcknowledged] = React.useState(false);

  React.useEffect(() => {
    setAcknowledged(localStorage.getItem("scanner_disclaimer_ack") === "true");
    (async () => {
      try {
        const res = await fetch("/api/settings");
        if (!res.ok) throw new Error("Failed to load settings");
        const data = await res.json();
        setSettings({
          shodan_api_key: data.shodan_api_key ?? "",
          github_token: data.github_token ?? "",
          default_port_range: data.default_port_range ?? "1-1000",
          throttle_max_per_second: data.throttle_max_per_second ?? "10",
          throttle_max_concurrent: data.throttle_max_concurrent ?? "5",
          ai_discovery_enabled: data.ai_discovery_enabled !== "false",
          wordlist_custom: data.wordlist_custom ?? "",
        });
      } catch (err) {
        toast.error("Could not load settings", {
          description: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const save = async (key: string, value: string | boolean) => {
    setSaving({ key, value });
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, value: String(value) }),
      });
      if (!res.ok) throw new Error("Save failed");
      toast.success("Saved", { description: `${key} updated` });
    } catch (err) {
      toast.error("Could not save", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSaving(null);
    }
  };

  const saveMany = async (entries: [string, string | boolean][]) => {
    for (const [key, value] of entries) {
      await save(key, value);
    }
  };

  const SavingIndicator = ({ active }: { active: boolean }) =>
    active ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />;

  if (loading) {
    return (
      <div className="space-y-4 max-w-3xl">
        <div className="h-9 w-56 rounded-md bg-muted/50 animate-pulse" />
        <div className="h-40 rounded-lg bg-muted/50 animate-pulse" />
        <div className="h-40 rounded-lg bg-muted/50 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground text-sm mt-1">
          API keys, scan defaults and wordlist management. Stored locally in SQLite.
        </p>
      </div>

      {/* API keys */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <KeyRound className="w-4 h-4" /> API keys
          </CardTitle>
          <CardDescription>
            Used for enrichment and higher rate limits. Keys are stored on this machine only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5" htmlFor="shodan-key">
              Shodan API key
            </label>
            <div className="flex gap-2">
              <Input
                id="shodan-key"
                type="password"
                placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                value={settings.shodan_api_key}
                onChange={(e) => setSettings((s) => ({ ...s, shodan_api_key: e.target.value }))}
                className="font-mono flex-1"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => save("shodan_api_key", settings.shodan_api_key)}
                disabled={saving?.key === "shodan_api_key"}
                className="gap-1.5"
              >
                <SavingIndicator active={saving?.key === "shodan_api_key"} /> Save
              </Button>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5" htmlFor="github-token">
              GitHub token
            </label>
            <div className="flex gap-2">
              <Input
                id="github-token"
                type="password"
                placeholder="ghp_…"
                value={settings.github_token}
                onChange={(e) => setSettings((s) => ({ ...s, github_token: e.target.value }))}
                className="font-mono flex-1"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => save("github_token", settings.github_token)}
                disabled={saving?.key === "github_token"}
                className="gap-1.5"
              >
                <SavingIndicator active={saving?.key === "github_token"} /> Save
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              Raises the GitHub search rate limit and enables deeper scans. No special scopes needed.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Scan defaults */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ScanLine className="w-4 h-4" /> Scan defaults
          </CardTitle>
          <CardDescription>Defaults applied to new scans and discovery runs.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Default port range</label>
              <Select
                value={settings.default_port_range}
                onValueChange={(v) =>
                  setSettings((s) => ({ ...s, default_port_range: v ?? "1-1000" }))
                }
              >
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
              <label className="block text-sm font-medium mb-1.5" htmlFor="throttle-ps">
                Throttle max / second
              </label>
              <Input
                id="throttle-ps"
                type="number"
                min={1}
                max={50}
                value={settings.throttle_max_per_second}
                onChange={(e) => setSettings((s) => ({ ...s, throttle_max_per_second: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="throttle-conc">
                Max concurrent
              </label>
              <Input
                id="throttle-conc"
                type="number"
                min={1}
                max={10}
                value={settings.throttle_max_concurrent}
                onChange={(e) => setSettings((s) => ({ ...s, throttle_max_concurrent: e.target.value }))}
              />
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              saveMany([
                ["default_port_range", settings.default_port_range],
                ["throttle_max_per_second", settings.throttle_max_per_second],
                ["throttle_max_concurrent", settings.throttle_max_concurrent],
              ])
            }
            disabled={saving !== null}
            className="gap-1.5"
          >
            {saving !== null ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save scan defaults
          </Button>
        </CardContent>
      </Card>

      {/* AI discovery */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Cpu className="w-4 h-4" /> AI discovery
          </CardTitle>
          <CardDescription>Probe discovered hosts for exposed LLM / inference endpoints.</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Enable AI API discovery</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Sends lightweight probes to known AI-service endpoints on found hosts.
            </p>
          </div>
          <Switch
            checked={settings.ai_discovery_enabled}
            onCheckedChange={(v) => {
              setSettings((s) => ({ ...s, ai_discovery_enabled: v }));
              save("ai_discovery_enabled", v);
            }}
          />
        </CardContent>
      </Card>

      {/* Wordlist */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="w-4 h-4" /> Credential wordlist
          </CardTitle>
          <CardDescription>
            Custom user:pass entries appended to the built-in wordlist used by the credential check.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            className="font-mono text-xs h-32"
            placeholder={"root:password\nadmin:admin123\npi:raspberry"}
            value={settings.wordlist_custom}
            onChange={(e) => setSettings((s) => ({ ...s, wordlist_custom: e.target.value }))}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => save("wordlist_custom", settings.wordlist_custom)}
            disabled={saving?.key === "wordlist_custom"}
            className="gap-1.5"
          >
            <SavingIndicator active={saving?.key === "wordlist_custom"} /> Save wordlist
          </Button>
        </CardContent>
      </Card>

      {/* Legal */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> Legal & responsible use
          </CardTitle>
          <CardDescription>
            Scanner VPS is a security auditing tool. Scanning systems without authorization
            is illegal in most jurisdictions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => {
                const value = e.target.checked;
                setAcknowledged(value);
                localStorage.setItem("scanner_disclaimer_ack", String(value));
                if (value) toast.success("Acknowledged — thank you");
              }}
              className="mt-0.5 accent-primary"
            />
            <span className="text-sm text-muted-foreground">
              I acknowledge that I will only use this tool against systems I own or am
              explicitly authorized to test, and that I am responsible for my use of it.
            </span>
          </label>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Github className="w-3.5 h-3.5" />
            Local-first: all data stays in <code className="font-mono">data/scanner.db</code> on this machine.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
