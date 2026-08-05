# Task 14: Layout + Shared Components

## Goal
Update the root layout and create shared UI components.

## Context
- Working dir: C:\Users\activ\Projects\Scanner VPS
- shadcn/ui components in src/components/ui/ (button, input, select, badge, card, table, dialog, tabs, separator, scroll-area, tooltip, sonner, switch)
- next-themes installed
- lucide-react icons available
- src/lib/utils.ts has `cn()` utility

## Files to Create/Modify

### 1. Update `src/app/layout.tsx`
Add ThemeProvider, Sidebar, Disclaimer, Toaster:

```tsx
import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { Sidebar } from "@/components/layout/sidebar";
import { Disclaimer } from "@/components/disclaimer";
import "./globals.css";

export const metadata: Metadata = {
  title: "Scanner VPS",
  description: "Network scanner, AI API discovery & security audit tool",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          <Disclaimer />
          <div className="flex">
            <Sidebar />
            <main className="flex-1 p-6 ml-64">{children}</main>
          </div>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
```

### 2. Create `src/components/layout/sidebar.tsx`
A vertical sidebar with navigation links. Use lucide-react icons: Home, Scan, Globe, Github, Search, History, Settings, Shield. Active link highlighted with primary color. Fixed position, 64 (w-64) width.

### 3. Create `src/components/disclaimer.tsx`
Red banner at top with warning icon and dismiss button (X). Text: "⚠ Disclaimer: This tool is for security auditing of your OWN servers only. Unauthorized scanning may be illegal. Use responsibly." Dismissable with useState.

### 4. Create `src/components/shared/risk-badge.tsx`
Small badge component showing risk level with color:
- critical: red (bg-red-500/10 text-red-500)
- high: orange (bg-orange-500/10 text-orange-500)
- medium: yellow (bg-yellow-500/10 text-yellow-500)
- low: green (bg-green-500/10 text-green-500)
- info: blue (bg-blue-500/10 text-blue-500)
Use the Badge component from shadcn/ui.

### 5. Create `src/components/shared/target-input.tsx`
Input field with label "Target" and placeholder "IP or domain (e.g. 192.168.1.1 or example.com)". Uses shadcn Input.

### 6. Create `src/components/shared/stats-card.tsx`
Card showing a stat with icon, label, and value. Props: { icon: React.ReactNode, label: string, value: string | number, trend?: string }.
Uses shadcn Card. Large number display with muted label below.

## Non-UI dependency
Read from plan: `docs/superpowers/plans/2025-08-05-scanner-vps-plan.md`
Search for "Step 4: Write shared components" — the plan has code for provider-selector.tsx too.

## Steps
1. Create directories: components/layout, components/shared
2. Write all files
3. Run `npx tsc --noEmit` and `npm run build` — must pass
4. Commit

Report: C:\Users\activ\Projects\Scanner VPS\.superpowers\sdd\task-14-report.md
