import { EventEmitter } from 'events';

type StreamEvent = { type: string; data: unknown };

const MAX_BUFFERED_EVENTS = 5000;

/**
 * StreamManager — singleton EventEmitter that fans scan events out to SSE streams.
 *
 * Events are buffered per scanId so a client that connects *after* events were
 * emitted (e.g. a scan that failed instantly, before the browser attached its
 * EventSource) still receives the full event history on connect. Buffers are
 * dropped on complete/error to avoid unbounded growth.
 */
class StreamManager extends EventEmitter {
  private static instance: StreamManager;
  private buffers = new Map<string, StreamEvent[]>();

  static getInstance(): StreamManager {
    if (!StreamManager.instance) {
      StreamManager.instance = new StreamManager();
    }
    return StreamManager.instance;
  }

  private buffer(scanId: string, event: StreamEvent) {
    const list = this.buffers.get(scanId) ?? [];
    list.push(event);
    if (list.length > MAX_BUFFERED_EVENTS) list.shift();
    this.buffers.set(scanId, list);
  }

  private clearBuffer(scanId: string) {
    this.buffers.delete(scanId);
  }

  emitLine(scanId: string, line: string) {
    this.buffer(scanId, { type: 'line', data: line });
    this.emit(`scan:${scanId}:line`, line);
  }

  completeScan(scanId: string, summary: any) {
    this.buffer(scanId, { type: 'complete', data: summary });
    this.emit(`scan:${scanId}:complete`, summary);
  }

  emitError(scanId: string, error: string) {
    this.buffer(scanId, { type: 'error', data: error });
    this.emit(`scan:${scanId}:error`, error);
  }

  emitProgress(scanId: string, data: { percent: number; phase: string }) {
    this.buffer(scanId, { type: 'progress', data });
    this.emit(`scan:${scanId}:progress`, data);
  }

  /**
   * Emit an arbitrary-typed SSE event (e.g. 'stats' or 'finding') under the
   * given scanId. Clients receive `{ type, data }` exactly as passed.
   */
  emitEvent(scanId: string, type: string, data: unknown) {
    this.buffer(scanId, { type, data });
    this.emit(`scan:${scanId}:event`, { type, data });
  }

  getStream(scanId: string): ReadableStream {
    const manager = this;
    let onLine: ((line: string) => void) | undefined;
    let onProgress: ((data: any) => void) | undefined;
    let onComplete: ((summary: any) => void) | undefined;
    let onError: ((error: string) => void) | undefined;
    let onEvent: ((ev: { type: string; data: unknown }) => void) | undefined;

    return new ReadableStream({
      start(controller) {
        // Emit an initial keep-alive comment so Next.js flushes response headers
        // immediately (EventSource ignores SSE comment lines).
        controller.enqueue(': connected\n\n');

        // Replay buffered events emitted before this client connected.
        const buffered = manager.buffers.get(scanId) ?? [];
        for (const event of buffered) {
          controller.enqueue(`data: ${JSON.stringify(event)}\n\n`);
          if (event.type === 'complete' || event.type === 'error') {
            controller.close();
            return;
          }
        }

        onLine = (line: string) => {
          controller.enqueue(`data: ${JSON.stringify({ type: 'line', data: line })}\n\n`);
        };
        onProgress = (data: any) => {
          controller.enqueue(`data: ${JSON.stringify({ type: 'progress', data })}\n\n`);
        };
        const detach = () => {
          if (onLine) manager.removeListener(`scan:${scanId}:line`, onLine);
          if (onProgress) manager.removeListener(`scan:${scanId}:progress`, onProgress);
          if (onComplete) manager.removeListener(`scan:${scanId}:complete`, onComplete);
          if (onError) manager.removeListener(`scan:${scanId}:error`, onError);
          if (onEvent) manager.removeListener(`scan:${scanId}:event`, onEvent);
          manager.clearBuffer(scanId);
        };

        onComplete = (summary: any) => {
          controller.enqueue(`data: ${JSON.stringify({ type: 'complete', data: summary })}\n\n`);
          controller.close();
          detach();
        };
        onError = (error: string) => {
          controller.enqueue(`data: ${JSON.stringify({ type: 'error', data: error })}\n\n`);
          controller.close();
          detach();
        };
        onEvent = (ev: { type: string; data: unknown }) => {
          try {
            controller.enqueue(`data: ${JSON.stringify(ev)}\n\n`);
          } catch {
            detach(); // Controller already closed — drop this stream's listeners.
          }
        };

        manager.on(`scan:${scanId}:line`, onLine);
        manager.on(`scan:${scanId}:progress`, onProgress);
        manager.on(`scan:${scanId}:complete`, onComplete);
        manager.on(`scan:${scanId}:error`, onError);
        manager.on(`scan:${scanId}:event`, onEvent);
      },
      cancel() {
        // Client disconnected — remove this stream's listeners so the manager
        // doesn't accumulate stale handlers, and drop the buffered events.
        if (onLine) manager.removeListener(`scan:${scanId}:line`, onLine);
        if (onProgress) manager.removeListener(`scan:${scanId}:progress`, onProgress);
        if (onComplete) manager.removeListener(`scan:${scanId}:complete`, onComplete);
        if (onError) manager.removeListener(`scan:${scanId}:error`, onError);
        if (onEvent) manager.removeListener(`scan:${scanId}:event`, onEvent);
        manager.clearBuffer(scanId);
      },
    });
  }
}

export const streamManager = StreamManager.getInstance();
