import { useRef, useState } from 'react';
import { Camera, RotateCcw, Upload, X } from 'lucide-react';
import { drawToJpeg, fileToJpegDataUrl } from '../../lib/civic.ts';

export function PhotoCapture({
  value,
  onChange,
  label = 'Capture or Upload Street Photo',
}: {
  value: string | null;
  onChange: (dataUrl: string | null, source?: 'camera' | 'upload') => void;
  label?: string;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [camActive, setCamActive] = useState(false);
  const [camErr, setCamErr] = useState('');

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamActive(false);
  };

  const startCamera = async () => {
    setCamErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCamActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCamErr('Camera permission was blocked or unavailable. Use Upload Photo instead.');
    }
  };

  const snapPhoto = () => {
    if (!videoRef.current) return;
    const jpeg = drawToJpeg(videoRef.current, 1280, 0.82);
    stopCamera();
    if (jpeg) onChange(jpeg, 'camera');
  };

  const onFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCamErr('');
    try {
      const jpeg = await fileToJpegDataUrl(file, 1280, 0.82);
      onChange(jpeg, 'upload');
    } catch {
      setCamErr('Could not read that image file. Try a JPEG or PNG photo.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-3">
      <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-muted">{label}</div>

      {camActive ? (
        <div className="relative rounded-2xl overflow-hidden bg-ink border border-ink/15">
          <video ref={videoRef} playsInline muted className="w-full max-h-72 object-cover" />
          <div className="p-3 flex items-center justify-between bg-ink/90 text-white">
            <button type="button" onClick={stopCamera} className="btn-outline !text-white !border-white/30 !py-2 !px-3.5">
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
            <button type="button" onClick={snapPhoto} className="btn-primary !py-2 !px-4">
              <Camera className="w-3.5 h-3.5" /> Snap Evidence
            </button>
          </div>
        </div>
      ) : value ? (
        <div className="relative rounded-2xl overflow-hidden border border-ink/15 bg-ink/5">
          <img src={value} alt="Civic evidence preview" className="w-full max-h-72 object-cover" />
          <div className="p-3 bg-paper/95 border-t border-ink/10 flex items-center justify-between gap-2">
            <span className="font-mono-tech text-[11px] text-civic-green">Photo ready (JPEG compressed)</span>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="btn-outline !py-1.5 !px-3 text-xs"
            >
              <RotateCcw className="w-3 h-3" /> Retake
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-dashed border-ink/20 bg-paper/60 p-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button type="button" onClick={startCamera} className="btn-dark w-full sm:w-auto">
            <Camera className="w-4 h-4" /> Open Live Camera
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="btn-outline w-full sm:w-auto"
          >
            <Upload className="w-4 h-4" /> Upload Photo
          </button>
        </div>
      )}

      <input ref={fileRef} type="file" accept="image/*" onChange={onFilePick} className="hidden" />
      {camErr && <p className="text-xs text-signal">{camErr}</p>}
    </div>
  );
}
