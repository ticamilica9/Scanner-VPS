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
