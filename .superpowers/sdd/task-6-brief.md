# Task 6: IP Generator + Throttler + Classifier

## Goal
Create three files in `src/lib/discovery/`: `ip-generator.ts`, `throttler.ts`, `classifier.ts`.

## Context
Working dir: C:\Users\activ\Projects\Scanner VPS
Types available in src/lib/types.ts

## Step 1: Create directory

```powershell
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\lib\discovery"
```

## Step 2: Write `src/lib/discovery/ip-generator.ts`

```typescript
const PROVIDER_RANGES: Record<string, string[]> = {
  aws: ['3.0.0.0/8', '13.0.0.0/8', '18.0.0.0/8', '52.0.0.0/8', '54.0.0.0/8'],
  gcp: ['34.0.0.0/8', '35.0.0.0/8'],
  azure: ['20.0.0.0/8', '40.0.0.0/8'],
  do: ['64.0.0.0/8', '104.0.0.0/8', '138.0.0.0/8', '142.0.0.0/8', '143.0.0.0/8', '146.0.0.0/8', '147.0.0.0/8', '149.0.0.0/8', '152.0.0.0/8', '155.0.0.0/8', '156.0.0.0/8', '157.0.0.0/8', '159.0.0.0/8', '161.0.0.0/8', '162.0.0.0/8', '164.0.0.0/8', '165.0.0.0/8', '167.0.0.0/8', '168.0.0.0/8', '170.0.0.0/8', '174.0.0.0/8', '192.0.0.0/8', '198.0.0.0/8', '199.0.0.0/8', '205.0.0.0/8', '206.0.0.0/8', '207.0.0.0/8', '208.0.0.0/8', '209.0.0.0/8'],
  hetzner: ['5.0.0.0/8', '46.0.0.0/8', '49.0.0.0/8', '65.0.0.0/8', '78.0.0.0/8', '88.0.0.0/8', '91.0.0.0/8', '94.0.0.0/8', '95.0.0.0/8', '116.0.0.0/8', '135.0.0.0/8', '144.0.0.0/8', '148.0.0.0/8', '171.0.0.0/8', '176.0.0.0/8', '185.0.0.0/8', '188.0.0.0/8', '195.0.0.0/8', '212.0.0.0/8', '213.0.0.0/8'],
  ovh: ['37.0.0.0/8', '46.0.0.0/8', '51.0.0.0/8', '54.0.0.0/8', '79.0.0.0/8', '87.0.0.0/8', '91.0.0.0/8', '92.0.0.0/8', '94.0.0.0/8', '135.0.0.0/8', '137.0.0.0/8', '141.0.0.0/8', '142.0.0.0/8', '145.0.0.0/8', '146.0.0.0/8', '147.0.0.0/8', '149.0.0.0/8', '151.0.0.0/8', '152.0.0.0/8', '158.0.0.0/8', '164.0.0.0/8', '167.0.0.0/8', '176.0.0.0/8', '178.0.0.0/8', '185.0.0.0/8', '188.0.0.0/8', '192.0.0.0/8', '193.0.0.0/8', '195.0.0.0/8', '198.0.0.0/8', '200.0.0.0/8', '212.0.0.0/8', '213.0.0.0/8', '217.0.0.0/8'],
};

const PRIVATE_RANGES = [
  { start: ipToInt('10.0.0.0'), end: ipToInt('10.255.255.255') },
  { start: ipToInt('172.16.0.0'), end: ipToInt('172.31.255.255') },
  { start: ipToInt('192.168.0.0'), end: ipToInt('192.168.255.255') },
  { start: ipToInt('127.0.0.0'), end: ipToInt('127.255.255.255') },
  { start: ipToInt('0.0.0.0'), end: ipToInt('0.255.255.255') },
  { start: ipToInt('224.0.0.0'), end: ipToInt('255.255.255.255') },
];

function ipToInt(ip: string): number {
  return ip.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet), 0) >>> 0;
}

function intToIp(int: number): string {
  return [(int >>> 24) & 255, (int >>> 16) & 255, (int >>> 8) & 255, int & 255].join('.');
}

function cidrToRange(cidr: string): { start: number; end: number } {
  const [ip, bits] = cidr.split('/');
  const start = ipToInt(ip);
  const mask = ~((1 << (32 - parseInt(bits))) - 1) >>> 0;
  return { start: start & mask, end: (start | ~mask) >>> 0 };
}

function isPrivate(ip: string): boolean {
  const int = ipToInt(ip);
  return PRIVATE_RANGES.some(r => int >= r.start && int <= r.end);
}

export function generateRandomIPs(count: number, options?: {
  provider?: 'all' | 'aws' | 'gcp' | 'azure' | 'do' | 'hetzner' | 'ovh';
  excludePrivate?: boolean;
}): string[] {
  const excludePrivate = options?.excludePrivate ?? true;
  const provider = options?.provider ?? 'all';
  let ranges: string[];
  if (provider === 'all') { ranges = Object.values(PROVIDER_RANGES).flat(); }
  else { ranges = PROVIDER_RANGES[provider] || Object.values(PROVIDER_RANGES).flat(); }
  const parsedRanges = ranges.map(cidrToRange);
  const ips: string[] = [];
  const seen = new Set<string>();
  const maxAttempts = count * 100;
  let attempts = 0;
  while (ips.length < count && attempts < maxAttempts) {
    const range = parsedRanges[Math.floor(Math.random() * parsedRanges.length)];
    const randomInt = range.start + Math.floor(Math.random() * (range.end - range.start));
    const ip = intToIp(randomInt);
    if (!seen.has(ip) && (!excludePrivate || !isPrivate(ip))) {
      seen.add(ip); ips.push(ip);
    }
    attempts++;
  }
  return ips;
}

export function getProviderRanges(provider: string): string[] {
  return PROVIDER_RANGES[provider] || [];
}

export function getAvailableProviders(): string[] {
  return Object.keys(PROVIDER_RANGES);
}
```

## Step 3: Write `src/lib/discovery/throttler.ts`

```typescript
export class Throttler {
  private queue: Array<{
    fn: () => Promise<any>;
    resolve: (value: any) => void;
    reject: (err: any) => void;
  }> = [];
  private running = 0;
  private completed = 0;
  private lastSecondTimestamps: number[] = [];

  constructor(
    private maxPerSecond: number = 10,
    private maxConcurrent: number = 5
  ) {}

  async add<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.push({ fn, resolve, reject });
      this.process();
    });
  }

  private async process() {
    while (this.queue.length > 0 && this.running < this.maxConcurrent) {
      const now = Date.now();
      this.lastSecondTimestamps = this.lastSecondTimestamps.filter(t => now - t < 1000);
      if (this.lastSecondTimestamps.length >= this.maxPerSecond) {
        const oldest = this.lastSecondTimestamps[0];
        const waitMs = 1000 - (now - oldest) + 10;
        await new Promise(r => setTimeout(r, waitMs));
        continue;
      }
      const task = this.queue.shift()!;
      this.running++;
      this.lastSecondTimestamps.push(Date.now());
      try {
        const result = await task.fn();
        this.running--;
        this.completed++;
        task.resolve(result);
      } catch (err) {
        this.running--;
        task.reject(err);
      }
      setImmediate(() => this.process());
    }
  }

  getStats() {
    return { queued: this.queue.length, running: this.running, completed: this.completed, rate: this.maxPerSecond };
  }
}
```

## Step 4: Write `src/lib/discovery/classifier.ts`

```typescript
import type { DiscoveredPort } from '../types';

export type HostClass = 'web_server' | 'database' | 'ssh_only' | 'admin_panel' | 'ai_service' | 'iot_device' | 'unknown';

export interface ClassifiedTarget {
  ip: string;
  classification: HostClass;
  tags: string[];
}

export function classifyTarget(ip: string, ports: DiscoveredPort[]): ClassifiedTarget {
  const openPorts = ports.filter(p => p.state === 'open');
  const portNumbers = new Set(openPorts.map(p => p.port));
  const tags: string[] = [];
  const aiPorts = [11434, 8000, 8001, 1234, 1337, 5001, 7860, 8188, 3000, 4000, 5000];
  const hasAI = openPorts.some(p => aiPorts.includes(p.port));
  if (hasAI) tags.push('ai/llm');
  const adminVersions = ['cpanel', 'plesk', 'phpmyadmin', 'webmin', 'vesta', 'directadmin'];
  if (openPorts.some(p => adminVersions.some(v => p.version.toLowerCase().includes(v)))) { tags.push('admin_panel'); }
  const dbPorts = [3306, 5432, 27017, 6379, 9200, 11211];
  if (openPorts.some(p => dbPorts.includes(p.port))) { tags.push('database'); }
  if (portNumbers.has(80) || portNumbers.has(443) || portNumbers.has(8080) || portNumbers.has(8443)) { tags.push('web_server'); }
  if (portNumbers.size === 1 && portNumbers.has(22)) { tags.push('ssh_only'); }
  let classification: HostClass = 'unknown';
  if (hasAI) classification = 'ai_service';
  else if (tags.includes('admin_panel')) classification = 'admin_panel';
  else if (tags.includes('database') && !tags.includes('web_server')) classification = 'database';
  else if (tags.includes('web_server')) classification = 'web_server';
  else if (tags.includes('ssh_only')) classification = 'ssh_only';
  return { ip, classification, tags };
}
```

## Step 5: Verify

```powershell
cd "C:\Users\activ\Projects\Scanner VPS"
npx tsc --noEmit
```

## Step 6: Commit

```bash
cd "/c/Users/activ/Projects/Scanner VPS"
git add src/lib/discovery/
git commit -m "feat: add IP generator, throttler, and classifier"
```
