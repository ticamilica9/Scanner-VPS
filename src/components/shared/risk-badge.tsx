import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Risk } from "@/lib/types";

export type RiskLevel = Risk["level"];

const RISK_STYLES: Record<RiskLevel, string> = {
  critical: "bg-red-500/10 text-red-500",
  high: "bg-orange-500/10 text-orange-500",
  medium: "bg-yellow-500/10 text-yellow-500",
  low: "bg-green-500/10 text-green-500",
  info: "bg-blue-500/10 text-blue-500",
};

interface RiskBadgeProps {
  level: RiskLevel;
  label?: string;
  className?: string;
}

export function RiskBadge({ level, label, className }: RiskBadgeProps) {
  return (
    <Badge className={cn(RISK_STYLES[level], "capitalize", className)}>
      {label ?? level}
    </Badge>
  );
}
