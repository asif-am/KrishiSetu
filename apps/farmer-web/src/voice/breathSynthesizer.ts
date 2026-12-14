import { getAudioContext } from "./audioEffects";

/**
 * Acoustic Breath Synthesizer
 * Synthesizes a subtle human micro-inhalation cue before vocal delivery begins.
 */
function createBreathNoiseBuffer(ctx: AudioContext, durationSeconds: number): AudioBuffer {
  const frameCount = Math.floor(ctx.sampleRate * durationSeconds);
  const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
  const channelData = buffer.getChannelData(0);

  let lastOut = 0.0;
  for (let i = 0; i < frameCount; i++) {
    const white = Math.random() * 2 - 1;
    lastOut = lastOut * 0.95 + white * 0.05;
    channelData[i] = lastOut * 1.8;
  }
  return buffer;
}

/**
 * Plays a ~170 ms soft inhalation breath cue before vocal delivery.
 */
export function playAcousticInhale(customCtx?: AudioContext | null): Promise<void> {
  return new Promise<void>((resolve) => {
    try {
      const ctx = customCtx || getAudioContext();
      if (!ctx) return resolve();

      const duration = 0.17;
      const now = ctx.currentTime;

      const source = ctx.createBufferSource();
      source.buffer = createBreathNoiseBuffer(ctx, duration);

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = "bandpass";
      bandpass.frequency.setValueAtTime(1250, now);
      bandpass.Q.setValueAtTime(1.6, now);

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(2600, now);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.exponentialRampToValueAtTime(0.032, now + 0.08);
      gainNode.gain.setValueAtTime(0.032, now + 0.12);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      source.connect(bandpass);
      bandpass.connect(lowpass);
      lowpass.connect(gainNode);
      gainNode.connect(ctx.destination);

      source.start(now);
      source.stop(now + duration);
      source.onended = () => {
        try {
          source.disconnect();
          bandpass.disconnect();
          lowpass.disconnect();
          gainNode.disconnect();
        } catch {}
        resolve();
      };

      setTimeout(resolve, Math.round(duration * 1000) + 30);
    } catch {
      resolve();
    }
  });
}
