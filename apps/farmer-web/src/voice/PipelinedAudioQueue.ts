import {
  playPrepared,
  prepareSpeech,
  stopNaturalSpeech,
  type PreparedSpeech,
} from "./speechSynthesizer";

/**
 * PipelinedAudioQueue
 *
 * Fetching audio and playing audio are separate steps.
 *
 * - enqueue() starts the fetch for the new sentence at once. The fetch
 *   does not make sound and does not stop the sentence that plays now.
 * - The player plays one sentence at a time, in queue order. It never
 *   starts the next sentence until the current sound has ended.
 *
 * While a sentence plays, the fetch for the next sentence runs in the
 * background. By the time the current sentence ends, the next sound is
 * usually ready, so the gap between sentences stays small.
 */

interface QueueItem {
  text: string;
  prepared: Promise<PreparedSpeech>;
}

export class PipelinedAudioQueue {
  private queue: QueueItem[] = [];
  private isPlaying = false;
  private isFinished = false;
  private aborted = false;
  private onEndCallbacks: (() => void)[] = [];
  private abortController: AbortController | null = null;

  constructor(
    private language: string,
    private isOnline?: boolean,
    private onPlayStart?: () => void,
  ) {}

  enqueue(sentence: string): void {
    if (this.aborted || !sentence.trim()) return;
    const text = sentence.trim();
    this.queue.push({
      text,
      prepared: this.startFetch(text),
    });
    if (!this.isPlaying) {
      void this.playNext();
    }
  }

  /** Fetch only. This never makes sound and never stops current sound. */
  private startFetch(text: string): Promise<PreparedSpeech> {
    if (!this.abortController) {
      this.abortController = new AbortController();
    }
    return prepareSpeech({
      text,
      language: this.language,
      isOnline: this.isOnline ?? false,
      signal: this.abortController.signal,
    });
  }

  finish(): void {
    this.isFinished = true;
    if (!this.isPlaying && this.queue.length === 0) {
      this.finalize();
    }
  }

  abort(): void {
    this.aborted = true;
    this.queue = [];
    this.abortController?.abort();
    stopNaturalSpeech();
    this.finalize();
  }

  private async playNext(): Promise<void> {
    if (this.aborted) return;
    if (this.queue.length === 0) {
      this.isPlaying = false;
      if (this.isFinished) {
        this.finalize();
      }
      return;
    }

    this.isPlaying = true;
    const item = this.queue.shift()!;

    if (this.onPlayStart) {
      this.onPlayStart();
      this.onPlayStart = undefined;
    }

    try {
      // Wait for the fetch that started at enqueue time. It ran while the
      // previous sentence played, so this wait is usually zero.
      const prepared = await item.prepared;
      if (!this.aborted) {
        // Play one sentence to completion. playPrepared never stops
        // itself and never starts early, so sentences cannot overlap.
        await playPrepared(prepared);
      }
    } catch (err) {
      if (!this.aborted) {
        console.warn("[PipelinedAudioQueue] Playback chunk error:", err);
      }
    }

    if (!this.aborted) {
      void this.playNext();
    }
  }

  private finalize(): void {
    const cbs = this.onEndCallbacks;
    this.onEndCallbacks = [];
    cbs.forEach((cb) => cb());
  }

  waitForEnd(): Promise<void> {
    if (this.aborted || (this.isFinished && !this.isPlaying && this.queue.length === 0)) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.onEndCallbacks.push(resolve);
    });
  }
}
