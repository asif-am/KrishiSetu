import type {
  VoiceAssistantApi,
  VoiceAssistantCallbacks,
  VoiceAssistantOptions,
  VoiceAssistantState,
} from "./types";
import { stopNaturalSpeech } from "./speechSynthesizer";
import { playGeminiWakeTune } from "./audioEffects";
import { detectSupportedMimeType, blobToBase64, extractCompleteSentence } from "./audioUtils";
import { PipelinedAudioQueue } from "./PipelinedAudioQueue";

export { detectSupportedMimeType };

function getSpeechRecognitionCtor(): any {
  if (typeof window === "undefined") return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

function resolveSpeechLocale(language?: string): string {
  if (!language || language === "hi") return "hi-IN";
  if (language === "en") return "en-IN";
  return language.includes("-") ? language : `${language}-IN`;
}

/**
 * RealtimeVoiceAssistant
 * State-machine orchestrator for conversational voice turns with VAD and barge-in.
 */
export class RealtimeVoiceAssistant {
  private state: VoiceAssistantState = "idle";
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private recordedChunks: Blob[] = [];
  private liveTranscript = "";
  private speechRecognizer: any = null;

  private isRunning = false;
  private isSpeaking = false;
  private bargeInDetected = false;
  private speechDetected = false;
  private speechStartTime = 0;
  private lastLoudTime = 0;
  private accumulatedSpeechMs = 0;
  private ambientNoiseFloor = 0.004;
  private calibrationUntil = 0;
  private rearmUntil = 0;
  private monitorInterval: number | null = null;
  private recognitionRestartTimer: number | null = null;
  private turnSequence = 0;
  private turnFinalizing = false;
  private recentAssistantAnswers: string[] = [];

  private activeAudioQueue: PipelinedAudioQueue | null = null;
  private activeStreamAbortController: AbortController | null = null;

  private silenceMs: number;
  private minSpeechMs: number;
  private maxTurnMs: number;
  private silenceThresholdRms: number;
  private bargeInThresholdRms: number;
  private bargeInEnabled: boolean;

  constructor(
    private api: VoiceAssistantApi,
    private options: VoiceAssistantOptions,
    private callbacks: VoiceAssistantCallbacks,
  ) {
    this.silenceMs = options.silenceMs ?? 700;
    this.minSpeechMs = options.minSpeechMs ?? 250;
    this.maxTurnMs = options.maxTurnMs ?? 18000;
    this.silenceThresholdRms = options.silenceThresholdRms ?? 0.006;
    this.bargeInThresholdRms = options.bargeInThresholdRms ?? 0.018;
    this.bargeInEnabled = options.bargeInEnabled ?? true;
  }

  public updateOptions(newOptions: Partial<VoiceAssistantOptions>): void {
    this.options = { ...this.options, ...newOptions };
    if (newOptions.silenceMs !== undefined) this.silenceMs = newOptions.silenceMs;
    if (newOptions.minSpeechMs !== undefined) this.minSpeechMs = newOptions.minSpeechMs;
    if (newOptions.silenceThresholdRms !== undefined) this.silenceThresholdRms = newOptions.silenceThresholdRms;
    if (newOptions.maxTurnMs !== undefined) this.maxTurnMs = newOptions.maxTurnMs;
    if (newOptions.bargeInThresholdRms !== undefined) this.bargeInThresholdRms = newOptions.bargeInThresholdRms;
    if (newOptions.bargeInEnabled !== undefined) this.bargeInEnabled = newOptions.bargeInEnabled;
  }

  private setState(newState: VoiceAssistantState): void {
    this.state = newState;
    this.callbacks.onStateChange?.(newState);
  }

  private setMicrophoneMuted(muted: boolean): void {
    this.mediaStream?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }

  private isAcousticEcho(transcript: string): boolean {
    const cleanUser = transcript.toLowerCase().replace(/[^a-z0-9\u0900-\u097F]/g, " ").trim();
    if (!cleanUser || cleanUser.length < 3) return false;

    for (const recent of this.recentAssistantAnswers) {
      const cleanAssistant = recent.toLowerCase().replace(/[^a-z0-9\u0900-\u097F]/g, " ").trim();
      if (!cleanAssistant) continue;
      if (cleanAssistant.includes(cleanUser)) return true;
      const words = cleanUser.split(/\s+/).filter((w) => w.length > 2);
      if (words.length >= 2 && words.filter((w) => cleanAssistant.includes(w)).length / words.length >= 0.75) {
        return true;
      }
    }
    return false;
  }

  private async setupAudioAnalyser(stream: MediaStream): Promise<void> {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioContext = new AudioCtx();
    if (this.audioContext.state === "suspended") {
      await this.audioContext.resume();
    }

    const source = this.audioContext.createMediaStreamSource(stream);
    const highpass = this.audioContext.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.setValueAtTime(100, this.audioContext.currentTime);
    highpass.Q.setValueAtTime(0.707, this.audioContext.currentTime);

    const lowpass = this.audioContext.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(6500, this.audioContext.currentTime);
    lowpass.Q.setValueAtTime(0.707, this.audioContext.currentTime);

    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.05;

    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(this.analyser);
  }

  async start(): Promise<void> {
    if (this.isRunning) return;

    try {
      this.isRunning = true;
      this.turnSequence += 1;

      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      await this.setupAudioAnalyser(this.mediaStream);

      try {
        await playGeminiWakeTune(this.audioContext);
      } catch (err) {
        console.warn("[RealtimeVoice] Wake tune notice:", err);
      }

      if (!this.isRunning) return;
      this.setMicrophoneMuted(false);
      this.startListeningTurn();
    } catch (err) {
      this.stop();
      this.setState("error");
      this.callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  }

  private teardownSpeechRecognizer(abort: boolean): void {
    if (!this.speechRecognizer) return;
    try {
      this.speechRecognizer.onend = null;
      if (abort) this.speechRecognizer.abort();
      else this.speechRecognizer.stop();
    } catch {}
    this.speechRecognizer = null;
  }

  stop(): void {
    this.isRunning = false;
    this.isSpeaking = false;
    this.bargeInDetected = false;
    this.turnSequence += 1;
    this.stopMonitor();

    if (this.recognitionRestartTimer !== null) {
      clearTimeout(this.recognitionRestartTimer);
      this.recognitionRestartTimer = null;
    }

    this.activeAudioQueue?.abort();
    this.activeAudioQueue = null;
    this.activeStreamAbortController?.abort();
    this.activeStreamAbortController = null;

    stopNaturalSpeech();
    this.setMicrophoneMuted(false);

    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      try { this.mediaRecorder.stop(); } catch {}
    }
    this.mediaRecorder = null;
    this.teardownSpeechRecognizer(true);

    this.mediaStream?.getTracks().forEach((track) => track.stop());
    this.mediaStream = null;

    if (this.audioContext && this.audioContext.state !== "closed") {
      try { void this.audioContext.close(); } catch {}
    }
    this.audioContext = null;
    this.analyser = null;

    this.recordedChunks = [];
    this.liveTranscript = "";
    this.speechDetected = false;
    this.accumulatedSpeechMs = 0;
    this.turnFinalizing = false;
    this.setState("idle");
  }

  private createSpeechRecognizer(turnId: number): void {
    const SpeechRec = getSpeechRecognitionCtor();
    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.lang = resolveSpeechLocale(this.options.language);

      rec.onresult = (evt: any) => {
        if (!this.isRunning || this.turnFinalizing || turnId !== this.turnSequence || this.state !== "listening") return;
        let combined = "";
        for (let i = 0; i < evt.results.length; i++) {
          const value = evt.results[i]?.[0]?.transcript;
          if (value) combined += `${value} `;
        }
        combined = combined.trim();
        if (!combined) return;
        this.liveTranscript = combined;
        this.callbacks.onLiveTranscript?.(combined);
      };

      rec.onerror = (evt: any) => {
        if (evt?.error && evt.error !== "no-speech" && evt.error !== "aborted") {
          console.warn("[SpeechRecognition] Notice:", evt.error);
        }
      };

      rec.onend = () => {
        if (!this.isRunning || this.turnFinalizing || turnId !== this.turnSequence || this.state !== "listening") return;
        this.recognitionRestartTimer = window.setTimeout(() => {
          this.recognitionRestartTimer = null;
          if (this.isRunning && !this.turnFinalizing && turnId === this.turnSequence) {
            this.createSpeechRecognizer(turnId);
          }
        }, 120);
      };

      rec.start();
      this.speechRecognizer = rec;
    } catch (err) {
      console.warn("[SpeechRecognition] Unavailable; backend STT remains active:", err);
    }
  }

  private startListeningTurn(): void {
    if (!this.isRunning || !this.mediaStream) return;

    const turnId = ++this.turnSequence;
    this.turnFinalizing = false;
    this.setMicrophoneMuted(false);
    this.setState("listening");
    this.recordedChunks = [];
    this.liveTranscript = "";
    this.speechDetected = false;
    this.speechStartTime = 0;
    this.lastLoudTime = 0;
    this.accumulatedSpeechMs = 0;
    this.ambientNoiseFloor = Math.max(0.0025, this.ambientNoiseFloor);
    this.calibrationUntil = Date.now() + 650;
    this.rearmUntil = Date.now() + 1050;

    this.teardownSpeechRecognizer(true);
    this.createSpeechRecognizer(turnId);

    const mimeType = detectSupportedMimeType();
    try {
      this.mediaRecorder = new MediaRecorder(this.mediaStream, { mimeType });
    } catch {
      this.mediaRecorder = new MediaRecorder(this.mediaStream);
    }

    const recorder = this.mediaRecorder;
    recorder.ondataavailable = (event) => {
      if (event.data?.size > 0 && turnId === this.turnSequence) {
        this.recordedChunks.push(event.data);
      }
    };
    recorder.onstop = () => {
      if (this.isRunning && turnId === this.turnSequence) {
        void this.handleAudioTurn(mimeType, turnId);
      }
    };

    try {
      recorder.start(100);
    } catch (err) {
      this.setState("error");
      this.callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    this.startMonitor(turnId);
  }

  private analyzeVoiceFrequencies(): { isVoice: boolean; rms: number } {
    if (!this.analyser) return { isVoice: false, rms: 0 };

    const timeData = new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(timeData);
    let sumSquares = 0;
    for (const value of timeData) {
      const normalized = (value - 128) / 128;
      sumSquares += normalized * normalized;
    }
    const rms = Math.sqrt(sumSquares / timeData.length);

    const freqData = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(freqData);
    const binHz = (this.audioContext?.sampleRate ?? 48000) / this.analyser.fftSize;
    let totalEnergy = 0;
    let speechEnergy = 0;
    for (let i = 1; i < freqData.length; i++) {
      const hz = i * binHz;
      if (hz > 8000) break;
      const energy = freqData[i] * freqData[i];
      totalEnergy += energy;
      if (hz >= 120 && hz <= 4200) speechEnergy += energy;
    }

    const threshold = Math.max(this.silenceThresholdRms, this.ambientNoiseFloor * 3.15 + 0.0018, 0.0065);
    const speechBandRatio = totalEnergy > 0 ? speechEnergy / totalEnergy : 0;
    return { isVoice: rms >= threshold && speechBandRatio >= 0.30, rms };
  }

  private startMonitor(turnId: number): void {
    this.stopMonitor();
    if (!this.analyser) return;

    const turnStartTime = Date.now();
    let consecutiveVoiceFrames = 0;
    let consecutiveQuietFrames = 0;

    this.monitorInterval = window.setInterval(() => {
      if (!this.analyser || !this.isRunning || turnId !== this.turnSequence || this.turnFinalizing) return;

      const { isVoice, rms } = this.analyzeVoiceFrequencies();
      const now = Date.now();
      this.callbacks.onAudioLevel?.(Math.min(1, Math.max(0, (rms - this.ambientNoiseFloor) * 18)));

      if (now < this.calibrationUntil || now < this.rearmUntil) {
        if (rms < this.ambientNoiseFloor * 1.8 + 0.004) {
          this.ambientNoiseFloor = this.ambientNoiseFloor * 0.96 + rms * 0.04;
        }
        return;
      }

      if (isVoice) {
        consecutiveVoiceFrames += 1;
        consecutiveQuietFrames = 0;
      } else {
        consecutiveQuietFrames += 1;
        consecutiveVoiceFrames = Math.max(0, consecutiveVoiceFrames - 1);
        if (!this.speechDetected || now - this.lastLoudTime > 500) {
          this.ambientNoiseFloor = this.ambientNoiseFloor * 0.985 + rms * 0.015;
        }
      }

      if (!this.speechDetected && consecutiveVoiceFrames >= 5) {
        this.speechDetected = true;
        this.speechStartTime = now;
        this.lastLoudTime = now;
      }

      if (this.speechDetected) {
        if (isVoice) {
          this.lastLoudTime = now;
          this.accumulatedSpeechMs += 50;
        }
        const silenceDuration = now - this.lastLoudTime;
        const hasWords = this.liveTranscript.trim().length >= 2;
        const enoughSpeech = this.accumulatedSpeechMs >= this.minSpeechMs;

        if (silenceDuration >= this.silenceMs && consecutiveQuietFrames >= 6 && (hasWords || enoughSpeech)) {
          this.finishRecording();
          return;
        }
        if (!hasWords && now - this.speechStartTime > 3500 && silenceDuration >= 900) {
          this.restartListeningTurn();
          return;
        }
      }

      if (now - turnStartTime >= this.maxTurnMs) {
        if (this.speechDetected || this.liveTranscript.trim()) this.finishRecording();
        else this.restartListeningTurn();
      }
    }, 50);
  }

  private stopMonitor(): void {
    if (this.monitorInterval !== null) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = null;
    }
  }

  private finishRecording(): void {
    if (this.turnFinalizing || !this.isRunning) return;
    if (!this.speechDetected && !this.liveTranscript.trim()) return;

    this.turnFinalizing = true;
    this.stopMonitor();
    this.teardownSpeechRecognizer(false);

    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      try { this.mediaRecorder.stop(); } catch {}
    }
  }

  private restartListeningTurn(): void {
    if (!this.isRunning || this.turnFinalizing) return;
    this.turnFinalizing = true;
    this.stopMonitor();
    this.teardownSpeechRecognizer(true);

    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      this.mediaRecorder.onstop = null;
      try { this.mediaRecorder.stop(); } catch {}
    }
    this.mediaRecorder = null;
    this.turnFinalizing = false;
    window.setTimeout(() => {
      if (this.isRunning) this.startListeningTurn();
    }, 80);
  }

  private startBargeInListener(): () => void {
    if (!this.bargeInEnabled || !this.isRunning || !this.mediaStream) return () => {};

    this.bargeInDetected = false;
    let consecutiveFrames = 0;
    const playbackStartTime = Date.now();

    const interval = window.setInterval(() => {
      if (!this.analyser || !this.isSpeaking || this.bargeInDetected || Date.now() - playbackStartTime < 450) return;
      const { isVoice, rms } = this.analyzeVoiceFrequencies();
      if (isVoice && rms >= this.bargeInThresholdRms) {
        if (++consecutiveFrames >= 4) this.triggerBargeIn(`Human voice surge (RMS: ${rms.toFixed(3)})`);
      } else {
        consecutiveFrames = Math.max(0, consecutiveFrames - 1);
      }
    }, 50);

    let bargeInRec: any = null;
    const SpeechRec = getSpeechRecognitionCtor();
    if (SpeechRec) {
      try {
        bargeInRec = new SpeechRec();
        bargeInRec.continuous = true;
        bargeInRec.interimResults = true;
        bargeInRec.lang = resolveSpeechLocale(this.options.language);
        bargeInRec.onresult = (evt: any) => {
          if (!this.isSpeaking || this.bargeInDetected || Date.now() - playbackStartTime < 450) return;
          for (let i = 0; i < evt.results.length; i++) {
            const trans = (evt.results[i][0]?.transcript || "").trim();
            if (trans.length >= 3 && !this.isAcousticEcho(trans)) {
              this.triggerBargeIn(`Spoken phrase "${trans}"`);
              break;
            }
          }
        };
        bargeInRec.onerror = () => {};
        bargeInRec.start();
      } catch {}
    }

    return () => {
      clearInterval(interval);
      if (bargeInRec) {
        try { bargeInRec.abort(); } catch {}
      }
    };
  }

  private triggerBargeIn(reason: string): void {
    if (this.bargeInDetected || !this.isSpeaking) return;
    this.bargeInDetected = true;
    this.isSpeaking = false;
    console.log(`[RealtimeVoice] BARGE-IN (${reason})`);

    this.activeAudioQueue?.abort();
    this.activeAudioQueue = null;
    this.activeStreamAbortController?.abort();
    this.activeStreamAbortController = null;
    stopNaturalSpeech();

    this.setState("interrupted");
    this.callbacks.onBargeIn?.();

    window.setTimeout(() => {
      if (this.isRunning) this.startListeningTurn();
    }, 100);
  }

  private async transcribeTurnAudio(mimeType: string, initialLanguage: string): Promise<{ transcript: string; language: string }> {
    const audioBlob = new Blob(this.recordedChunks, { type: mimeType });
    let transcript = this.liveTranscript.trim();
    let language = initialLanguage;

    if (transcript.length < 3 && audioBlob.size >= 400) {
      try {
        const result = await this.api.transcribe(await blobToBase64(audioBlob), mimeType, language);
        transcript = result.text?.trim() || "";
        if (result.language) {
          language = result.language;
          this.callbacks.onLanguageDetected?.(result.language);
        }
      } catch (err) {
        console.warn("[RealtimeVoice] Backend STT failed:", err);
      }
    }

    this.liveTranscript = "";
    return { transcript, language };
  }

  private async playAssistantResponse(transcript: string, activeLanguage: string): Promise<void> {
    const stopBargeIn = this.startBargeInListener();
    let accumulatedAnswer = "";
    let sentenceBuffer = "";
    const audioQueue = new PipelinedAudioQueue(
      activeLanguage,
      this.options.isOnline,
      () => {
        this.setState("speaking");
        this.isSpeaking = true;
        this.bargeInDetected = false;
      },
    );
    this.activeAudioQueue = audioQueue;

    const abortController = new AbortController();
    this.activeStreamAbortController = abortController;
    const mode = this.options.mode || "hybrid";

    try {
      if (typeof this.api.chatStream === "function") {
        await this.api.chatStream(
          transcript,
          activeLanguage,
          mode,
          (delta) => {
            if (this.bargeInDetected || !this.isRunning) return;
            accumulatedAnswer += delta;
            sentenceBuffer += delta;
            let extracted = extractCompleteSentence(sentenceBuffer);
            while (extracted) {
              audioQueue.enqueue(extracted.sentence);
              sentenceBuffer = extracted.remainder;
              extracted = extractCompleteSentence(sentenceBuffer);
            }
            this.callbacks.onAssistantResponse?.(accumulatedAnswer);
          },
          abortController.signal,
        );
        if (sentenceBuffer.trim() && !this.bargeInDetected) audioQueue.enqueue(sentenceBuffer.trim());
      } else {
        const result = await this.api.chat(transcript, activeLanguage, mode);
        accumulatedAnswer = result.answer?.trim() || "";
        if (accumulatedAnswer) audioQueue.enqueue(accumulatedAnswer);
      }
      audioQueue.finish();

      if (accumulatedAnswer) {
        this.recentAssistantAnswers.unshift(accumulatedAnswer);
        if (this.recentAssistantAnswers.length > 5) this.recentAssistantAnswers.pop();
        this.callbacks.onAssistantResponse?.(accumulatedAnswer);
      }

      await audioQueue.waitForEnd();
    } catch (err: any) {
      if (err?.name !== "AbortError" && this.isRunning && !this.bargeInDetected) {
        console.warn("[RealtimeVoice] Assistant stream error:", err);
        const fallback =
          activeLanguage === "hi" || /[\u0900-\u097F]/.test(transcript)
            ? "माफ़ कीजिए, आपकी बात संसाधित नहीं हो पाई। कृपया दोबारा बोलें।"
            : "Sorry, I could not process that request. Please try again.";
        audioQueue.enqueue(fallback);
        audioQueue.finish();
        await audioQueue.waitForEnd();
      }
    } finally {
      stopBargeIn();
      this.isSpeaking = false;
      this.activeAudioQueue = null;
      this.activeStreamAbortController = null;
    }
  }

  private async handleAudioTurn(mimeType: string, turnId: number): Promise<void> {
    if (!this.isRunning || turnId !== this.turnSequence) return;
    this.setState("processing");

    const watchdogTimer = window.setTimeout(() => {
      if (this.state === "processing" && this.isRunning && turnId === this.turnSequence) {
        console.warn("[RealtimeVoice] Processing watchdog fired; returning to listening.");
        this.startListeningTurn();
      }
    }, 20000);

    try {
      const { transcript, language } = await this.transcribeTurnAudio(mimeType, this.options.language || "auto");
      if (!transcript || this.isAcousticEcho(transcript)) {
        if (transcript) console.log("[RealtimeVoice] Discarded acoustic feedback:", transcript);
        if (this.isRunning && turnId === this.turnSequence) this.startListeningTurn();
        return;
      }

      this.callbacks.onUserTranscript?.(transcript);
      if (!this.isRunning || turnId !== this.turnSequence) return;

      await this.playAssistantResponse(transcript, language);

      if (!this.isRunning || this.bargeInDetected || turnId !== this.turnSequence) return;
      await new Promise((resolve) => setTimeout(resolve, 1050));
      if (this.isRunning && !this.bargeInDetected) this.startListeningTurn();
    } catch (err) {
      this.setState("error");
      this.callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
      if (this.isRunning) window.setTimeout(() => this.startListeningTurn(), 1000);
    } finally {
      clearTimeout(watchdogTimer);
    }
  }
}
