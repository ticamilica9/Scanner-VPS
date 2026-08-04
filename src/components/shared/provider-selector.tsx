"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

export const PROVIDER_OPTIONS = [
  { value: "aws", label: "AWS" },
  { value: "gcp", label: "GCP" },
  { value: "azure", label: "Azure" },
  { value: "do", label: "DigitalOcean" },
  { value: "hetzner", label: "Hetzner" },
  { value: "ovh", label: "OVH" },
] as const;

export type ProviderValue = (typeof PROVIDER_OPTIONS)[number]["value"];

interface ProviderSelectorProps {
  value?: string[];
  onChange?: (providers: string[]) => void;
  className?: string;
}

export function ProviderSelector({ value, onChange, className }: ProviderSelectorProps) {
  const [internal, setInternal] = React.useState<string[]>([]);
  const selected = value ?? internal;

  const toggle = (provider: string) => {
    const next = selected.includes(provider)
      ? selected.filter((p) => p !== provider)
      : [...selected, provider];
    setInternal(next);
    onChange?.(next);
  };

  return (
    <div className={className}>
      <span className="block text-sm font-medium mb-1.5">Provider</span>
      <div className="flex flex-wrap gap-2">
        {PROVIDER_OPTIONS.map((option) => {
          const isSelected = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isSelected}
              onClick={() => toggle(option.value)}
              className={cn(
                "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors",
                isSelected
                  ? "border-primary bg-primary/10 text-primary font-medium"
                  : "border-input text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              {isSelected && <Check className="w-3.5 h-3.5" />}
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
