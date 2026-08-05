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
import type { GitHubFinding } from "@/lib/types";
import { ChevronDown, ExternalLink, FileSearch, GitBranch } from "lucide-react";
import { cn } from "@/lib/utils";

interface GithubFindingsListProps {
  findings: GitHubFinding[];
  className?: string;
}

export function GithubFindingsList({ findings, className }: GithubFindingsListProps) {
  const [expanded, setExpanded] = React.useState<string | null>(null);

  if (findings.length === 0) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-2 py-14 text-center", className)}>
        <FileSearch className="w-8 h-8 text-muted-foreground/50" />
        <p className="text-sm text-muted-foreground">No findings for this query.</p>
        <p className="text-xs text-muted-foreground/70">
          Try a different keyword, pattern, or an authenticated token for better results.
        </p>
      </div>
    );
  }

  const criticalCount = findings.filter((f) => f.risk === "critical").length;
  const uniqueRepos = new Set(findings.map((f) => f.repo)).size;

  return (
    <div className={className}>
      <div className="flex items-center gap-3 mb-3 text-xs text-muted-foreground">
        <Badge variant="outline" className="font-mono">{findings.length} findings</Badge>
        <Badge variant="outline" className="font-mono">{uniqueRepos} repos</Badge>
        {criticalCount > 0 && (
          <Badge className="bg-red-500/10 text-red-500 font-mono">{criticalCount} critical</Badge>
        )}
      </div>

      <div className="rounded-lg border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8" />
              <TableHead>Repository</TableHead>
              <TableHead className="hidden sm:table-cell">File</TableHead>
              <TableHead className="w-14">Line</TableHead>
              <TableHead className="hidden md:table-cell">Match</TableHead>
              <TableHead className="hidden lg:table-cell">Type</TableHead>
              <TableHead>Risk</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {findings.map((f, i) => {
              const rowId = `${f.repo}#${f.file}#${f.line}#${i}`;
              const isOpen = expanded === rowId;
              return (
                <React.Fragment key={rowId}>
                  <TableRow
                    className="cursor-pointer hover:bg-accent/50"
                    onClick={() => setExpanded(isOpen ? null : rowId)}
                  >
                    <TableCell>
                      <ChevronDown
                        className={cn("w-4 h-4 text-muted-foreground transition-transform", isOpen && "rotate-180")}
                      />
                    </TableCell>
                    <TableCell>
                      <a
                        href={f.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5 font-mono text-sm hover:text-primary hover:underline"
                      >
                        <GitBranch className="w-3.5 h-3.5 text-muted-foreground" />
                        {f.repo}
                        <ExternalLink className="w-3 h-3 text-muted-foreground" />
                      </a>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell font-mono text-xs text-muted-foreground max-w-44 truncate">
                      {f.file}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{f.line}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      <code className="block max-w-72 truncate text-xs text-muted-foreground font-mono">
                        {f.match}
                      </code>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {f.type}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <RiskBadge level={f.risk} />
                    </TableCell>
                  </TableRow>
                  {isOpen && (
                    <TableRow className="bg-muted/30">
                      <TableCell />
                      <TableCell colSpan={6}>
                        <div className="py-2 space-y-2">
                          <p className="text-xs text-muted-foreground">
                            Full match on line {f.line} of{" "}
                            <span className="font-mono">{f.file}</span>:
                          </p>
                          <pre className="rounded-md border border-border bg-black/50 p-3 font-mono text-xs text-zinc-200 overflow-x-auto whitespace-pre-wrap break-all">
                            {f.match}
                          </pre>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </React.Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
