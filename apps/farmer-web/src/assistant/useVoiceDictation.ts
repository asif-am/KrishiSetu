import { useState, useRef, useEffect, useCallback } from "react";
import { api } from "../api";

interface UseVoiceDictationProps {
  input: string;
  setInput: (value: string | ((prev: string) => string)) => void;
  language: string;
  isOnline: boolean;
  onToast?: (msg: string) => void;
  onBeforeStart?: () => void;
}

export function useVoiceDictation({
  input,
  setInput,
  language,
  isOnline,
  onToast,
  onBeforeStart,
}: UseVoiceDictationProps) {
  const [isDictating, setIsDictating] = useState(false);
  const dictationBaseTextRef = useRef<string>("");
  const dictationRecorderRef = useRef<MediaRecorder | null>(null);
  const dictationStreamRef = useRef<MediaStream | null>(null);
  const dictationRecognitionRef = useRef<any>(null);

  const stopDictation = useCallback(() => {
    if (dictationRecognitionRef.current) {
      try {
        dictationRecognitionRef.current.stop();
      } catch {}
      dictationRecognitionRef.current = null;
    }
    if (dictationRecorderRef.current && dictationRecorderRef.current.state !== "inactive") {
      try {
        dictationRecorderRef.current.stop();
      } catch {}
    }
    if (dictationStreamRef.current) {
      try {
        dictationStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch {}
      dictationStreamRef.current = null;
    }
    setIsDictating(false);
  }, []);

  const toggleDictation = useCallback(async () => {
    if (isDictating) {
      stopDictation();
      return;
    }

    onBeforeStart?.();
    dictationBaseTextRef.current = input.trim();

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = language === "hi" ? "hi-IN" : "en-IN";

        recognition.onresult = (event: any) => {
          let interimTranscript = "";
          let finalTranscript = "";
          for (let i = 0; i < event.results.length; ++i) {
            const res = event.results[i];
            if (res.isFinal) {
              finalTranscript += res[0].transcript + " ";
            } else {
              interimTranscript += res[0].transcript;
            }
          }
          const spoken = (finalTranscript + interimTranscript).trim();
          const base = dictationBaseTextRef.current;
          if (spoken) {
            setInput(base ? `${base} ${spoken}` : spoken);
          }
        };

        recognition.onerror = (e: any) => {
          console.warn("Dictation recognition error:", e);
          setIsDictating(false);
        };

        recognition.onend = () => {
          setIsDictating(false);
        };

        dictationRecognitionRef.current = recognition;
        recognition.start();
        setIsDictating(true);
        return;
      } catch (err) {
        console.warn("SpeechRecognition start failed, trying fallback:", err);
      }
    }

    // Fallback: MediaRecorder + Backend Gemini STT
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      dictationStreamRef.current = stream;
      const chunks: Blob[] = [];
      const mimeType = typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported?.("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      dictationRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        dictationStreamRef.current = null;
        dictationRecorderRef.current = null;
        if (chunks.length > 0) {
          try {
            const blob = new Blob(chunks, { type: mimeType });
            const reader = new FileReader();
            reader.onload = async () => {
              const base64Audio = (reader.result as string).split(",")[1];
              if (base64Audio) {
                const res = await api.speech.stt(
                  base64Audio,
                  mimeType,
                  language === "hi" ? "hi" : "en",
                  isOnline ? "online" : "offline"
                );
                if (res.text?.trim()) {
                  const base = dictationBaseTextRef.current;
                  const newText = res.text.trim();
                  setInput(base ? `${base} ${newText}` : newText);
                }
              }
            };
            reader.readAsDataURL(blob);
          } catch (sttErr) {
            console.warn("Fallback STT failed:", sttErr);
          }
        }
      };

      recorder.start(100);
      setIsDictating(true);
    } catch (micErr) {
      console.warn("Microphone access failed for dictation:", micErr);
      setIsDictating(false);
      onToast?.(
        language === "hi"
          ? "माइक्रोफ़ोन एक्सेस विफल रहा। कृपया अनुमति जांचें।"
          : "Microphone access failed. Please check permissions."
      );
    }
  }, [input, isDictating, isOnline, language, onBeforeStart, onToast, setInput, stopDictation]);

  useEffect(() => {
    return () => {
      stopDictation();
    };
  }, [stopDictation]);

  return {
    isDictating,
    toggleDictation,
    stopDictation,
  };
}
