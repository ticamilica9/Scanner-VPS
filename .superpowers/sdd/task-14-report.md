# Task 14 Report: Layout + Shared Components

**Status:** Complete

## What was done

### 1. `src/app/layout.tsx` (updated)
Wrapped the app in `ThemeProvider` (next-themes, `attribute="class" defaultTheme="dark" enableSystem`), added `<Disclaimer />`, fixed `<Sidebar />` with `<main className="flex-1 p-6 ml-64">`, and `<Toaster />` from `@/components/ui/sonner`. Added `Metadata` (title "Scanner VPS", description "Network scanner, AI API discovery & security audit tool"). Preserved the existing Geist font setup (`--font-sans` variable) because `globals.css`'s `@theme inline` maps `--font-sans` to the Geist variable.

### 2. `src/components/layout/sidebar.tsx` (created)
Exact code from the plan. Fixed `w-64` sidebar with 7 nav links (Dashboard, Scanner, Discover, GitHub Scan, Env Crawler, History, Settings) using lucide-react icons (Home, Scan, Globe, Github, Search, History, Settings) plus a Shield logo header. Active link highlighted via `bg-primary/10 text-primary font-medium` using `usePathname()`.

### 3. `src/components/disclaimer.tsx` (created)
Exact code from the plan. Fixed top red banner (`bg-red-950/90`) with `ShieldAlert` icon, the legal disclaimer text, and an `X` dismiss button using `useState` (returns `null` when dismissed).

### 4. `src/components/shared/risk-badge.tsx` (created)
`RiskBadge` accepting `level: Risk["level"]` (typed from `src/lib/types.ts`), optional `label` (defaults to the level, capitalized), optional `className`. Color mapping per brief:
- critical: `bg-red-500/10 text-red-500`
- high: `bg-orange-500/10 text-orange-500`
- medium: `bg-yellow-500/10 text-yellow-500`
- low: `bg-green-500/10 text-green-500`
- info: `bg-blue-500/10 text-blue-500`

Renders via shadcn `Badge`; `cn()`/tailwind-merge correctly overrides the default variant's `bg-primary text-primary-foreground`.

### 5. `src/components/shared/target-input.tsx` (created)
`TargetInput` — labeled shadcn `Input` with default label "Target", placeholder "IP or domain (e.g. 192.168.1.1 or example.com)", `htmlFor`/`id` wired (custom `id` prop respected), all native input props forwarded.

### 6. `src/components/shared/stats-card.tsx` (created)
`StatsCard` with props `{ icon: React.ReactNode, label, value: string | number, trend?: string, className? }`. Uses shadcn `Card`/`CardContent`, large `text-3xl font-bold` value with muted label, optional trend line, icon on the right.

### 7. `src/components/shared/provider-selector.tsx` (created)
`ProviderSelector` — VPS provider multi-select (AWS, GCP, Azure, DigitalOcean, Hetzner, OVH) as toggle chips with `Check` icon for selected state. Props: `value?: string[]` (controlled), `onChange?: (providers: string[]) => void`, `className?`. Uncontrolled mode via internal `useState`. `PROVIDER_OPTIONS` and `ProviderValue` exported for reuse. The plan's Step 4 contains no exact code for the shared components (only sidebar/disclaimer/layout), so this follows the brief's spec ("standard React component with Tailwind + shadcn styling, accepting typed props").

## Verification

- `npx tsc --noEmit` — passed, exit 0
- `npm run build` — passed, exit 0; all 16 pages/routes generated successfully

## Files created/modified

- M `src/app/layout.tsx`
- A `src/components/layout/sidebar.tsx`
- A `src/components/disclaimer.tsx`
- A `src/components/shared/risk-badge.tsx`
- A `src/components/shared/target-input.tsx`
- A `src/components/shared/stats-card.tsx`
- A `src/components/shared/provider-selector.tsx`

## Notes

- `Toaster` from `@/components/ui/sonner` is a client component; importing it in the server layout is fine (Next.js handles the boundary).
- The Geist font was kept in the layout (deviation from the plan's literal snippet) to avoid breaking `font-sans` styling in globals.css.
