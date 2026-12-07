/**
 * Autosave: a debounced write after every action, plus an immediate write when the page is
 * hidden or closed, so a power cut loses at most the action in flight.
 */
export interface AutosaveTarget {
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
}

export interface AutosaveOptions {
  delayMs?: number;
  /** Writes the current state. Must not throw. */
  write: () => Promise<void>;
  /** Window (pagehide) and document (visibilitychange) to listen on. */
  win?: AutosaveTarget;
  doc?: AutosaveTarget & { visibilityState?: string };
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

export class Autosave {
  private timer: unknown = null;
  private pending = false;
  private writing: Promise<void> | null = null;
  private readonly delay: number;
  private readonly onHide: () => void;
  private readonly onPageHide: () => void;
  writes = 0;

  constructor(private readonly opts: AutosaveOptions) {
    this.delay = opts.delayMs ?? 300;
    this.onHide = () => {
      if (opts.doc?.visibilityState === 'hidden') void this.flush();
    };
    this.onPageHide = () => void this.flush();
    opts.doc?.addEventListener('visibilitychange', this.onHide);
    opts.win?.addEventListener('pagehide', this.onPageHide);
  }

  /** Ask for a save soon. Repeated calls within the delay collapse into one write. */
  schedule(): void {
    this.pending = true;
    if (this.timer !== null) return;
    const set = this.opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.timer = set(() => {
      this.timer = null;
      void this.flush();
    }, this.delay);
  }

  /** Write now if anything is pending. */
  async flush(): Promise<void> {
    if (this.timer !== null) {
      const clear =
        this.opts.clearTimer ??
        ((id: unknown) => {
          clearTimeout(id as ReturnType<typeof setTimeout>);
        });
      clear(this.timer);
      this.timer = null;
    }
    if (this.writing) await this.writing;
    if (!this.pending) return;
    this.pending = false;
    this.writing = this.opts.write().finally(() => {
      this.writing = null;
    });
    this.writes += 1;
    await this.writing;
  }

  dispose(): void {
    this.opts.doc?.removeEventListener('visibilitychange', this.onHide);
    this.opts.win?.removeEventListener('pagehide', this.onPageHide);
  }
}
