# Task 3: StreamManager (SSE backbone)

## Goal
Create the StreamManager singleton that routes nmap output to SSE connections. Each scan gets its own event channel identified by scanId.

## Context
- Working dir: C:\Users\activ\Projects\Scanner VPS
- Existing: src/lib/types.ts (types), src/lib/db.ts (SQLite)

## Step 1: Create dir

```powershell
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\lib\scanner"
```

## Step 2: Write `src/lib/scanner/stream-manager.ts`

```typescript
import { EventEmitter } from 'events';

class StreamManager extends EventEmitter {
  private static instance: StreamManager;

  static getInstance(): StreamManager {
    if (!StreamManager.instance) {
      StreamManager.instance = new StreamManager();
    }
    return StreamManager.instance;
  }

  emitLine(scanId: string, line: string) {
    this.emit(`scan:${scanId}:line`, line);
  }

  completeScan(scanId: string, summary: any) {
    this.emit(`scan:${scanId}:complete`, summary);
  }

  emitError(scanId: string, error: string) {
    this.emit(`scan:${scanId}:error`, error);
  }

  emitProgress(scanId: string, data: { percent: number; phase: string }) {
    this.emit(`scan:${scanId}:progress`, data);
  }

  getStream(scanId: string): ReadableStream {
    const manager = this;
    return new ReadableStream({
      start(controller) {
        const onLine = (line: string) => {
          controller.enqueue(`data: ${JSON.stringify({ type: 'line', data: line })}\n\n`);
        };
        const onProgress = (data: any) => {
          controller.enqueue(`data: ${JSON.stringify({ type: 'progress', data })}\n\n`);
        };
        const onComplete = (summary: any) => {
          controller.enqueue(`data: ${JSON.stringify({ type: 'complete', data: summary })}\n\n`);
          controller.close();
        };
        const onError = (error: string) => {
          controller.enqueue(`data: ${JSON.stringify({ type: 'error', data: error })}\n\n`);
          controller.close();
        };

        manager.on(`scan:${scanId}:line`, onLine);
        manager.on(`scan:${scanId}:progress`, onProgress);
        manager.on(`scan:${scanId}:complete`, onComplete);
        manager.on(`scan:${scanId}:error`, onError);
      },
    });
  }
}

export const streamManager = StreamManager.getInstance();
```

## Step 3: Verify compiles

```powershell
cd "C:\Users\activ\Projects\Scanner VPS"
npx tsc --noEmit
```

## Step 4: Commit

```bash
cd "/c/Users/activ/Projects/Scanner VPS"
git add src/lib/scanner/stream-manager.ts
git commit -m "feat: add StreamManager for SSE streaming"
```

## Global Constraints
- Must compile with TypeScript strict mode
- Singleton pattern via getInstance()
- Event naming convention: `scan:${scanId}:eventType`
