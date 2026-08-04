"use client";
import { useState } from "react";
import { ShieldAlert, X } from "lucide-react";

export function Disclaimer() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div className="fixed top-0 left-0 right-0 z-50 bg-red-950/90 border-b border-red-800 text-red-200 px-4 py-2 text-sm flex items-center justify-between">
      <div className="flex items-center gap-2">
        <ShieldAlert className="w-4 h-4" />
        <span>
          <strong>⚠ Disclaimer:</strong> This tool is for security auditing of your OWN servers only.
          Unauthorized scanning may be illegal. Use responsibly.
        </span>
      </div>
      <button onClick={() => setDismissed(true)} className="hover:text-white">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
