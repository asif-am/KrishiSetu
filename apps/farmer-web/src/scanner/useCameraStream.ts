import { useCallback, useEffect, useRef, useState } from "react";

export function useCameraStream() {
  const [isLiveCameraActive, setIsLiveCameraActive] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopLiveCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsLiveCameraActive(false);
  };

  /**
   * The <video> element only exists after `isLiveCameraActive` becomes true.
   * So the stream is attached here, in an effect, and not inside startLiveCamera
   * (where the element is still null and the preview stays black).
   */
  const attachStream = useCallback(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    const played = video.play();
    if (played && typeof played.catch === "function") {
      played.catch((error) => console.warn("[Camera] Video play blocked:", error));
    }
  }, []);

  useEffect(() => {
    if (isLiveCameraActive) attachStream();
  }, [isLiveCameraActive, attachStream]);

  const startLiveCamera = async (facing: "environment" | "user" = cameraFacingMode): Promise<boolean> => {
    stopLiveCamera();
    setCameraError(null);

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("This device does not support the live camera");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facing,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraFacingMode(facing);
      setIsLiveCameraActive(true);
      // If the <video> element is already on screen, attach right away.
      window.setTimeout(attachStream, 0);
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      console.warn("[Camera] Live camera could not start:", err);
      setCameraError(name || (err instanceof Error ? err.message : "Unknown camera error"));
      setIsLiveCameraActive(false);
      return false;
    }
  };

  const flipCamera = async (): Promise<boolean> => {
    const nextFacing = cameraFacingMode === "environment" ? "user" : "environment";
    return startLiveCamera(nextFacing);
  };

  const captureFrame = (): string | null => {
    const video = videoRef.current;
    if (!video) return null;
    if (!video.videoWidth || !video.videoHeight) return null;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    stopLiveCamera();
    return dataUrl;
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  return {
    isLiveCameraActive,
    cameraFacingMode,
    cameraError,
    videoRef,
    startLiveCamera,
    stopLiveCamera,
    flipCamera,
    captureFrame,
  };
}
