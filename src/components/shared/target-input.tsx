import * as React from "react";
import { Input } from "@/components/ui/input";

interface TargetInputProps extends React.ComponentProps<"input"> {
  label?: string;
}

export function TargetInput({ label = "Target", id, className, ...props }: TargetInputProps) {
  const inputId = id ?? "target";
  return (
    <div className={className}>
      <label htmlFor={inputId} className="block text-sm font-medium mb-1.5">
        {label}
      </label>
      <Input
        id={inputId}
        placeholder="IP or domain (e.g. 192.168.1.1 or example.com)"
        {...props}
      />
    </div>
  );
}
