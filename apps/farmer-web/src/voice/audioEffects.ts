/**
 * Procedural Web Audio Earcons & Chimes
 * Generates sparkling Gemini-style sound cues using native Web Audio API oscillators.
 */

let sharedAudioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx?.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Gemini-style 4-note ascending harmonic wake-up shimmer (F5 -> A5 -> C6 -> E6).
 */
export function playGeminiWakeTune(audioCtx?: AudioContext | null): Promise<void> {
  return new Promise((resolve) => {
    try {
      const ctx = audioCtx || getAudioContext();
      if (!ctx) return resolve();

      const notes = [
        { freq: 698.46, delay: 0.00, dur: 0.28, gain: 0.12 },
        { freq: 880.00, delay: 0.08, dur: 0.32, gain: 0.14 },
        { freq: 1046.5, delay: 0.16, dur: 0.38, gain: 0.16 },
        { freq: 1318.5, delay: 0.24, dur: 0.52, gain: 0.18 },
      ];

      const startTime = ctx.currentTime + 0.02;
      for (const { freq, delay, dur, gain: targetGain } of notes) {
        const t0 = startTime + delay;

        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t0);

        const shimmerOsc = ctx.createOscillator();
        shimmerOsc.type = "triangle";
        shimmerOsc.frequency.setValueAtTime(freq * 2.005, t0);

        const gainNode = ctx.createGain();
        gainNode.gain.setValueAtTime(0.0001, t0);
        gainNode.gain.exponentialRampToValueAtTime(targetGain, t0 + 0.025);
        gainNode.gain.exponentialRampToValueAtTime(targetGain * 0.45, t0 + dur * 0.4);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        const shimmerGain = ctx.createGain();
        shimmerGain.gain.setValueAtTime(0.0001, t0);
        shimmerGain.gain.exponentialRampToValueAtTime(targetGain * 0.22, t0 + 0.02);
        shimmerGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.7);

        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(4200, t0);

        osc.connect(gainNode);
        shimmerOsc.connect(shimmerGain);
        gainNode.connect(filter);
        shimmerGain.connect(filter);
        filter.connect(ctx.destination);

        osc.start(t0);
        shimmerOsc.start(t0);
        osc.stop(t0 + dur);
        shimmerOsc.stop(t0 + dur);
      }

      const last = notes[notes.length - 1];
      setTimeout(resolve, Math.round((last.delay + last.dur) * 1000) + 60);
    } catch {
      resolve();
    }
  });
}
