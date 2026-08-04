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
        // Emit an initial keep-alive comment so Next.js flushes response headers
        // immediately (EventSource ignores SSE comment lines).
        controller.enqueue(': connected\n\n');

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
