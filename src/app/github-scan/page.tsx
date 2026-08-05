"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { GithubFindingsList } from "@/components/github/github-findings-list";
import { toast } from "sonner";
import { Github, Loader2, Search, KeyRound } from "lucide-react";
import type { GitHubFinding } from "@/lib/types";

const PATTERNS = [
  { value: "all", label: "All built-in patterns" },
  { value: "api-keys", label: "API keys" },
  { value: "env-files", label: "Env files" },
  { value: "credentials", label: "Credentials & database URLs" },
  { value: "private-keys", label: "Private keys" },
];

const MAX_RESULTS = [10, 25, 50, 100];

export default function GithubScanPage() {
  const [query, setQuery] = React.useState("");
  const [pattern, setPattern] = React.useState("all");
  const [maxResults, setMaxResults] = React.useState("50");
  const [token, setToken] = React.useState("");
  const [findings, setFindings] = React.useState<GitHubFinding[] | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();

    // Keyword is optional — when empty, the server runs the queries of the
    // selected built-in pattern (the "all" default runs every pattern).
    if (!q) {
      toast.info("Using built-in patterns", {
        description: PATTERNS.find((p) => p.value === pattern)?.label ?? "All built-in patterns",
      });
    }

    setLoading(true);
    setError(null);
    setFindings(null);

    try {
      const res = await fetch("/api/github-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // The server only applies `patterns` when `query` is absent, so send
          // exactly one of them based on what the user provided.
          ...(q ? { query: q } : { patterns: pattern }),
          maxResults: Number(maxResults),
          githubToken: token.trim() || undefined,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Search failed (${res.status})`);
      }

      const data = await res.json();
      setFindings(data.findings ?? []);
      if (!data.findings?.length) {
        toast.info("No results", {
          description: "Try a different keyword or pattern, or use a GitHub token.",
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      toast.error("GitHub search failed", { description: message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">GitHub Secret Scanner</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Search public GitHub code for exposed API keys, credentials and private keys.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Github className="w-4 h-4" /> Search configuration
          </CardTitle>
          <CardDescription>
            Searches public code via the GitHub API (unauthenticated requests are rate-limited
            to 10/min — a token raises the limit to 30/min and unlocks more results).
            Leave the keyword empty to run the built-in pattern queries.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-1.5" htmlFor="gh-keyword">
                  Keyword / query <span className="text-muted-foreground font-normal">(optional)</span>
                </label>
                <Input
                  id="gh-keyword"
                  placeholder={"e.g. OPENAI_API_KEY, aws_secret — or leave empty to use the pattern below"}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Max results</label>
                <Select value={maxResults} onValueChange={(v) => setMaxResults(v ?? "50")}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MAX_RESULTS.map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium mb-1.5">Pattern</label>
                <Select value={pattern} onValueChange={(v) => setPattern(v ?? "all")}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PATTERNS.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5" htmlFor="gh-token">
                  GitHub token <span className="text-muted-foreground font-normal">(optional)</span>
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="gh-token"
                    type="password"
                    placeholder="ghp_…"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    className="pl-9 font-mono"
                  />
                </div>
              </div>
            </div>

            <Button type="submit" disabled={loading} className="gap-2">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              {loading ? "Searching GitHub…" : "Search GitHub"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {loading && (
        <div className="space-y-2">
          <div className="h-8 w-56 rounded-md bg-muted/50 animate-pulse" />
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-12 rounded-md bg-muted/50 animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <Card className="border-red-500/30">
          <CardContent className="p-4 text-sm text-red-400 font-mono">{error}</CardContent>
        </Card>
      )}

      {findings && !loading && (
        <GithubFindingsList findings={findings} />
      )}

      {!findings && !loading && !error && (
        <div className="rounded-lg border border-dashed py-12 text-center">
          <Github className="w-8 h-8 mx-auto text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground mt-2">
            Results will appear here as a searchable, expandable table.
          </p>
        </div>
      )}
    </div>
  );
}
