import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  RotateCcw,
  ScanLine,
  SwitchCamera,
  Upload,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';
import { CompressedImage, compressPalmImage } from '../lib/imageUtils';
import { HandSide } from '../types';

interface PalmScannerProps {
  onAnalyze: (image: CompressedImage, handSide: HandSide, label: string) => Promise<void>;
  isAnalyzing: boolean;
  canScan: boolean;
  onRequireSubscription: () => void;
  guideImagePath: string;
}

export const PalmScanner: React.FC<PalmScannerProps> = ({
  onAnalyze,
  isAnalyzing,
  canScan,
  onRequireSubscription,
  guideImagePath,
}) => {
  const [handSide, setHandSide] = useState<HandSide>('right');
  const [label, setLabel] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [preview, setPreview] = useState<CompressedImage | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    setUploadError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('المتصفح الحالي لا يدعم تشغيل الكاميرا مباشرة. يمكنك رفع صورة من المعرض بدلاً من ذلك.');
      return;
    }

    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 1600 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setPreview(null);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setCameraError(
        'لم يتم منح إذن الكاميرا أو الكاميرا غير متاحة. فعّل الإذن من المتصفح أو اختر صورة من المعرض.',
      );
    }
  };

  const handleFlipCamera = async () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    await startCamera(next);
  };

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    try {
      const compressed = await compressPalmImage(dataUrl);
      setPreview(compressed);
      setUploadError(null);
    } catch {
      setUploadError('تعذر معالجة الصورة الملتقطة. حاول مرة أخرى.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);
    setUploadError(null);
    stopCamera();

    if (!file.type.startsWith('image/')) {
      setUploadError('يرجى اختيار ملف صورة صالح (JPG أو PNG أو WebP).');
      return;
    }

    try {
      const compressed = await compressPalmImage(file);
      setPreview(compressed);
    } catch {
      setUploadError('تعذر قراءة الصورة المختارة. يرجى تجربة صورة أخرى.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleStartAnalysis = async () => {
    if (!preview) return;
    if (!canScan) {
      onRequireSubscription();
      return;
    }
    const cleanLabel = label.trim() || (handSide === 'right' ? 'قراءة اليد اليمنى' : 'قراءة اليد اليسرى');
    await onAnalyze(preview, handSide, cleanLabel);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Camera / Upload Viewport */}
      <div className="lg:col-span-7 space-y-4">
        <div className="relative aspect-[3/4] max-h-[560px] w-full mx-auto bg-[#161411] border border-[#2A251D] rounded-2xl overflow-hidden flex items-center justify-center">
          {cameraActive ? (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
              />
              {/* Subtle anatomical palm alignment outline */}
              <svg
                viewBox="0 0 300 400"
                className="pointer-events-none absolute inset-0 w-full h-full opacity-75"
                fill="none"
              >
                <g stroke="#D4A853" strokeWidth="1.8" strokeDasharray="6 6" opacity="0.85">
                  <path d="M112 200V95c0-10 18-10 18 0v85" />
                  <path d="M132 180V70c0-11 20-11 20 0v112" />
                  <path d="M154 182V84c0-10 19-10 19 0v102" />
                  <path d="M175 198V118c0-10 18-10 18 0v115c0 68-36 112-84 112-40 0-66-26-84-66l-16-38c-5-11 10-20 19-11l22 24c7 7 19 2 19-8v-28" />
                </g>
              </svg>
              {/* Camera top controls */}
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                <button
                  onClick={stopCamera}
                  aria-label="إغلاق الكاميرا"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-black/60 text-[#F3EFE6] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
                <button
                  onClick={handleFlipCamera}
                  aria-label="تبديل الكاميرا"
                  className="min-h-[44px] px-3 rounded-xl bg-black/60 text-[#F3EFE6] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <SwitchCamera className="w-4 h-4" />
                  تبديل العدسة
                </button>
              </div>
              {/* Shutter bar */}
              <div className="absolute bottom-4 left-0 right-0 flex flex-col items-center gap-2">
                <p className="text-xs text-[#F3EFE6] bg-black/60 px-3 py-1 rounded-lg">
                  ضع باطن الكف داخل الإطار بإضاءة متوازنة
                </p>
                <button
                  onClick={handleCapture}
                  aria-label="التقاط صورة الكف"
                  className="w-16 h-16 rounded-full border-4 border-[#F3EFE6] bg-[#D4A853] hover:bg-[#E1BA6D] active:scale-95 transition-transform shadow-lg cursor-pointer"
                />
              </div>
            </>
          ) : preview ? (
            <>
              <img
                src={preview.dataUrl}
                alt="صورة الكف المختارة للتحليل"
                className="w-full h-full object-cover"
              />
              {isAnalyzing && (
                <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center">
                  <div className="absolute top-0 left-0 right-0 h-0.5 bg-[#D4A853] shadow-[0_0_16px_rgba(212,168,83,0.9)] scan-beam" />
                  <div className="bg-[#0D0C0A]/90 border border-[#3A3122] rounded-xl px-5 py-3 text-center space-y-1">
                    <p className="text-sm font-bold text-[#D4A853]">جاري مسح خطوط الكف وهضابه</p>
                    <p className="text-xs text-[#A39A8A]">يرجى الانتظار بضع ثوانٍ...</p>
                  </div>
                </div>
              )}
              {!isAnalyzing && (
                <button
                  onClick={() => setPreview(null)}
                  className="absolute top-3 left-3 min-h-[40px] px-3 rounded-xl bg-black/70 text-[#F3EFE6] text-xs inline-flex items-center gap-1.5 hover:bg-black/90 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  تغيير الصورة
                </button>
              )}
            </>
          ) : (
            <div className="relative w-full h-full flex flex-col items-center justify-end">
              <img
                src={guideImagePath}
                alt="مثال توضيحي لوضعية تصوير الكف المثالية"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-55"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D0C0A] via-[#0D0C0A]/45 to-transparent" />
              <div className="relative z-10 p-6 w-full text-center space-y-2">
                <h3 className="font-display text-2xl font-bold text-[#F3EFE6]">
                  صوّر كفك أو ارفع صورة واضحة
                </h3>
                <p className="text-xs sm:text-sm text-[#D7D0C2] max-w-sm mx-auto leading-relaxed">
                  افتح أصابعك بهدوء ووجّه باطن الكف مباشرة نحو الإضاءة لإظهار خطوط القلب والرأس والحياة بوضوح.
                </p>
              </div>
            </div>
          )}
        </div>

        {(cameraError || uploadError) && (
          <div className="bg-[#281A17] border border-[#5B322B] rounded-xl p-3.5 flex items-start gap-2.5 text-sm text-[#F4CFC7]">
            <AlertCircle className="w-4 h-4 text-[#E58A7B] shrink-0 mt-0.5" />
            <p className="leading-relaxed">{cameraError || uploadError}</p>
          </div>
        )}

        {preview?.brightnessWarning && !isAnalyzing && (
          <div className="bg-[#231D13] border border-[#5A4621] rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-[#E7CFA1]">
            <AlertCircle className="w-4 h-4 text-[#D4A853] shrink-0 mt-0.5" />
            <p className="leading-relaxed">{preview.brightnessWarning}</p>
          </div>
        )}

        {/* Primary Capture / Upload Actions */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => startCamera('environment')}
            disabled={isAnalyzing}
            className="min-h-[48px] rounded-xl bg-[#1E1B16] border border-[#3A3122] text-[#F3EFE6] text-sm font-medium inline-flex items-center justify-center gap-2 hover:border-[#D4A853] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-4 h-4 text-[#D4A853]" />
            تصوير بالكاميرا
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isAnalyzing}
            className="min-h-[48px] rounded-xl bg-[#1E1B16] border border-[#3A3122] text-[#F3EFE6] text-sm font-medium inline-flex items-center justify-center gap-2 hover:border-[#D4A853] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4 text-[#D4A853]" />
            رفع من المعرض
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
      </div>

      {/* Controls & Tips */}
      <div className="lg:col-span-5 bg-[#161411] border border-[#2A251D] rounded-2xl p-6 space-y-6">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold text-[#F3EFE6]">إعدادات القراءة</h2>
          <p className="text-xs text-[#A39A8A]">اختر اليد واسم القراءة قبل بدء التحليل البصري</p>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#A39A8A]">أي يد تقوم بفحصها؟</label>
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0D0C0A] border border-[#2A251D] rounded-xl">
            <button
              type="button"
              onClick={() => setHandSide('right')}
              className={`min-h-[42px] rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                handSide === 'right'
                  ? 'bg-[#D4A853] text-[#0D0C0A] font-bold'
                  : 'text-[#A39A8A] hover:text-[#F3EFE6]'
              }`}
            >
              اليد اليمنى
            </button>
            <button
              type="button"
              onClick={() => setHandSide('left')}
              className={`min-h-[42px] rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                handSide === 'left'
                  ? 'bg-[#D4A853] text-[#0D0C0A] font-bold'
                  : 'text-[#A39A8A] hover:text-[#F3EFE6]'
              }`}
            >
              اليد اليسرى
            </button>
          </div>
          <p className="text-xs text-[#8C8272] pt-1">
            {handSide === 'right'
              ? 'تمثّل اليد اليمنى في الفراسة التقليدية المسار الواقعي والاختيارات المكتسبة.'
              : 'تمثّل اليد اليسرى الطبع الفطري والمواهب والميول الكامنة منذ النشأة.'}
          </p>
        </div>

        <div className="space-y-2">
          <label htmlFor="reading-label" className="block text-xs font-medium text-[#A39A8A]">
            اسم أو عنوان القراءة (اختياري)
          </label>
          <input
            id="reading-label"
            type="text"
            maxLength={60}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="مثال: قراءتي الأولى أو كف صديق"
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#0D0C0A] border border-[#2A251D] text-sm text-[#F3EFE6] placeholder:text-[#6B6357] focus:outline-none focus:border-[#D4A853]"
          />
        </div>

        <button
          type="button"
          onClick={handleStartAnalysis}
          disabled={!preview || isAnalyzing}
          className="w-full min-h-[50px] rounded-xl bg-[#D4A853] text-[#0D0C0A] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E1BA6D] active:scale-[0.99] transition-all disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          <ScanLine className="w-4 h-4" />
          {isAnalyzing
            ? 'جاري قراءة الكف...'
            : !canScan
              ? 'تفعيل الاشتراك لبدء القراءة'
              : 'ابدأ تحليل الكف الآن'}
        </button>

        <div className="pt-4 border-t border-[#2A251D] space-y-2.5">
          <p className="text-xs font-medium text-[#D4A853]">نصائح لأدق نتيجة بصرية</p>
          <ul className="space-y-2 text-xs text-[#A39A8A] leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#D4A853] shrink-0 mt-0.5" />
              <span>استخدم ضوء نافذة طبيعي أو إضاءة بيضاء غير مباشرة لتفادي اللمعان.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#D4A853] shrink-0 mt-0.5" />
              <span>أبقِ الكف مستوياً ومواجهاً للعدسة مع مباعدة طفيفة بين الأصابع.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#D4A853] shrink-0 mt-0.5" />
              <span>لا تُخزَّن صور يدك في الخادم أو قاعدة البيانات، بل يُحفظ التقرير النصي فقط.</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
