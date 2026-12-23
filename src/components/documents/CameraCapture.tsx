import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type CameraCaptureProps = {
  title: string;
  /** Recibe la foto sacada (JPEG). */
  onCapture: (photo: Blob) => void;
  onClose: () => void;
  /** Si el navegador no deja usar la camara aca, se cae a la camara del sistema. */
  onUnavailable: () => void;
};

/**
 * Camara dentro del CRM. En Android, abrir la app de camara del sistema (input con capture)
 * manda Chrome al fondo y, con poca memoria, el sistema lo cierra: al volver sale "No se pudo
 * completar la operacion por falta de memoria" y la foto se pierde. Asi la foto nunca sale de la pagina.
 */
export function CameraCapture({ title, onCapture, onClose, onUnavailable }: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          void video.play().catch(() => undefined);
        }
      })
      .catch(() => {
        if (!cancelled) onUnavailable();
      });
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const take = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    setTaking(true);
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    setTaking(false);
    if (blob) onCapture(blob);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-3" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex items-center justify-between pb-3 text-white">
        <p className="text-sm font-semibold">{title}</p>
        <button type="button" title="Cerrar" onClick={onClose} className="rounded-full p-2 hover:bg-white/10">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-2xl bg-black">
        <video
          ref={videoRef}
          playsInline
          muted
          onLoadedMetadata={() => setReady(true)}
          className="max-h-full max-w-full object-contain"
        />
        {!ready ? <Loader2 className="absolute h-8 w-8 animate-spin text-white" /> : null}
      </div>
      <p className="py-2 text-center text-xs text-white/70">Poné el DNI entero en el cuadro, de cerca, con buena luz y sin reflejos.</p>
      <Button className="mx-auto mb-2 w-full max-w-xs" disabled={!ready || taking} onClick={() => void take()}>
        {taking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}
        Sacar foto
      </Button>
    </div>
  );
}
