# Scanner VPS

A local-first network security auditing tool. Scanner VPS runs real nmap scans
against targets you specify, discovers services, analyzes risk, probes for
weak credentials, and scans public GitHub code for leaked secrets — all from a
web UI that runs on your own machine. Scan data is stored locally in SQLite.

> ⚠️ **Legal disclaimer** — Scanning systems without authorization is illegal in
> most jurisdictions. Only use this tool against systems you own or have
> explicit written permission to test. You are solely responsible for how you
> use it.

## Features

- Single-target nmap scans with live terminal output (SSE stream)
- Batched scans across many targets with throttled concurrency
- Service version detection and risk analysis (open ports, weak services)
- Credential checks against SSH, FTP, Redis, HTTP Basic (MySQL/PostgreSQL
  ports are reported as reachable but unverified — real auth checks need
  dedicated drivers)
- IP-range discovery (nmap `-sn` / optional masscan) and AI-endpoint probing
- GitHub secret scanner with built-in query patterns for leaked API keys,
  credentials, private keys and `.env` files
- Local settings: GitHub token, throttle defaults, custom wordlist, AI
  discovery toggle

## Prerequisites

- **Node.js 18+** (the app runs on Next.js)
- **nmap** — required for all scans. Install with your package manager:
  - Debian/Ubuntu: `sudo apt install nmap`
  - macOS: `brew install nmap`
  - Windows: from https://nmap.org/download.html
- **masscan** (optional) — speeds up network discovery. Falls back to nmap if
  missing.
- **Windows only**: the default TCP SYN scan (`-sS`) requires **Npcap**
  (https://npcap.com). Alternatively use the "TCP (connect)" scan mode if
  available.

## Install & run

```bash
npm install
npm run build
npm run start
```

Then open http://127.0.0.1:3000 in your browser.

For development with hot reload:

```bash
npm run dev
```

The server binds to `127.0.0.1` only — it is not exposed to the network. If you
intentionally want to expose it, change the host in `package.json` at your own
risk.

## Quick start

1. Open the **Scanner** page and enter a target (IP, hostname or CIDR range)
   — e.g. `192.168.1.1` or `example.com`. Pick a port range and scan options,
   then start the scan. Live output streams as nmap runs.
2. When the scan finishes, review open ports and the risk analysis. Use the
   **Credential check** to test open services against the built-in wordlist
   (extend it in **Settings**).
3. Use **Batch scan** to queue many targets at once — progress is tracked per
   batch and individual results land in **History**.
4. Use **Discover** to sweep a subnet for live hosts and known AI endpoints.
5. Use **GitHub Secret Scanner** to search public code for leaked secrets —
   leave the keyword empty to run the built-in pattern queries, or supply a
   GitHub token (Settings) for higher rate limits.

All data stays in `data/scanner.db` on your machine.

## Notes

- Batches are capped at 200 targets and 10 concurrent scans (server-enforced).
- Scan targets are validated server-side; nmap flag injection is rejected.
- API keys returned from the settings API are masked.
