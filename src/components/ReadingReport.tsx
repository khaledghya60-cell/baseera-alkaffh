import React, { useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  MessageSquareText,
  Compass,
  Briefcase,
  Heart,
  Layers,
} from 'lucide-react';
import { exportReadingCardPng } from '../lib/imageUtils';
import { PalmReadingResult } from '../types';

interface ReadingReportProps {
  reading: PalmReadingResult;
  photoDataUrl?: string | null;
  onOpenChat: () => void;
}

const LINE_COLORS: Record<string, string> = {
  heart: '#E59A7B',
  head: '#7DB0D9',
  life: '#D4A853',
  fate: '#C7A9D9',
  sun: '#85C49E',
};

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (!points || points.length < 2) return '';
  const clamped = points.map((p) => ({
    x: Math.max(2, Math.min(98, Number(p.x) || 50)),
    y: Math.max(2, Math.min(98, Number(p.y) || 50)),
  }));
  let d = `M ${clamped[0].x} ${clamped[0].y}`;
  for (let i = 1; i < clamped.length; i++) {
    const prev = clamped[i - 1];
    const curr = clamped[i];
    const cx = (prev.x + curr.x) / 2;
    const cy = (prev.y + curr.y) / 2;
    d += ` Q ${prev.x} ${prev.y} ${cx} ${cy}`;
  }
  const last = clamped[clamped.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

export const ReadingReport: React.FC<ReadingReportProps> = ({
  reading,
  photoDataUrl,
  onOpenChat,
}) => {
  const [selectedLineId, setSelectedLineId] = useState<string | null>(
    reading.lines[0]?.id ?? null,
  );
  const [showOverlay, setShowOverlay] = useState(true);
  const [exporting, setExporting] = useState(false);

  const selectedLine = reading.lines.find((l) => l.id === selectedLineId) || reading.lines[0];
  const dateStr = reading.createdAtMs
    ? new Date(reading.createdAtMs).toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportReadingCardPng(reading);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Summary */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-[#2A251D]">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#A39A8A]">
            <span>{reading.label}</span>
            <span aria-hidden="true">·</span>
            <span>{reading.handSide === 'right' ? 'اليد اليمنى' : 'اليد اليسرى'}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#D4A853] font-medium">{reading.elementType}</span>
            {dateStr && (
              <>
                <span aria-hidden="true">·</span>
                <span>{dateStr}</span>
              </>
            )}
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F3EFE6] leading-snug text-balance">
            {reading.personalityHeadline}
          </h2>
          <p className="text-sm sm:text-base text-[#D7D0C2] leading-relaxed">
            {reading.overallSummary}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          <button
            onClick={onOpenChat}
            className="min-h-[46px] px-5 rounded-xl bg-[#D4A853] text-[#0D0C0A] text-sm font-bold inline-flex items-center gap-2 hover:bg-[#E1BA6D] transition-colors whitespace-nowrap cursor-pointer"
          >
            <MessageSquareText className="w-4 h-4" />
            مناقشة مع الذكاء الاصطناعي
          </button>
          <button
            onClick={handleExport}
            disabled={exporting}
            className="min-h-[46px] px-4 rounded-xl bg-[#1E1B16] border border-[#3A3122] text-[#F3EFE6] text-sm font-medium inline-flex items-center gap-2 hover:border-[#D4A853] transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#D4A853]" />
            {exporting ? 'جاري التجهيز...' : 'حفظ كبطاقة PNG'}
          </button>
        </div>
      </div>

      {/* Interactive Photo Overlay + Lines Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {photoDataUrl && (
          <div className="lg:col-span-5 space-y-3">
            <div className="relative aspect-[3/4] max-h-[520px] w-full bg-[#161411] border border-[#2A251D] rounded-2xl overflow-hidden">
              <img
                src={photoDataUrl}
                alt="صورة الكف مع تحليل الخطوط"
                className="w-full h-full object-cover"
              />
              {showOverlay && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 w-full h-full"
                >
                  {reading.lines.map((line) => {
                    const isActive = line.id === selectedLine?.id;
                    const color = LINE_COLORS[line.id] || '#D4A853';
                    const d = buildSmoothPath(line.points);
                    if (!d) return null;
                    return (
                      <path
                        key={line.id}
                        d={d}
                        fill="none"
                        stroke={color}
                        strokeWidth={isActive ? '1.35' : '0.65'}
                        strokeLinecap="round"
                        opacity={isActive ? 0.98 : 0.45}
                      />
                    );
                  })}
                </svg>
              )}
              <button
                onClick={() => setShowOverlay((s) => !s)}
                className="absolute bottom-3 right-3 min-h-[40px] px-3 rounded-xl bg-black/75 text-[#F3EFE6] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                {showOverlay ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showOverlay ? 'إخفاء الخطوط' : 'إظهار الخطوط'}
              </button>
            </div>
            {reading.imageQualityNote && (
              <p className="text-xs text-[#8C8272] leading-relaxed">{reading.imageQualityNote}</p>
            )}
          </div>
        )}

        {/* Lines selector + detailed reading */}
        <div className={`${photoDataUrl ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-5`}>
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#F3EFE6] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#D4A853]" />
              قراءة الخطوط الرئيسية
            </h3>
            <div className="flex flex-wrap gap-2">
              {reading.lines.map((line) => {
                const active = line.id === selectedLine?.id;
                const accent = LINE_COLORS[line.id] || '#D4A853';
                return (
                  <button
                    key={line.id}
                    onClick={() => setSelectedLineId(line.id)}
                    className={`min-h-[42px] px-4 rounded-xl text-sm font-medium border transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-2 ${
                      active
                        ? 'bg-[#1E1B16] border-[#D4A853] text-[#F3EFE6]'
                        : 'bg-[#12100D] border-[#2A251D] text-[#A39A8A] hover:text-[#F3EFE6]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: accent }}
                    />
                    {line.nameAr}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedLine && (
            <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="font-display text-2xl font-bold text-[#F3EFE6]">
                  {selectedLine.nameAr}
                </h4>
                <div className="text-xs text-[#A39A8A] flex items-center gap-2">
                  <span>الوضوح: {selectedLine.clarity}</span>
                  <span aria-hidden="true">·</span>
                  <span>العمق: {selectedLine.depth}</span>
                </div>
              </div>
              <p className="text-sm font-medium text-[#D4A853] leading-relaxed">
                {selectedLine.summary}
              </p>
              <p className="text-sm text-[#D7D0C2] leading-8">{selectedLine.detailedReading}</p>
            </div>
          )}

          {/* Element & Love style */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-5 space-y-2">
              <h4 className="text-sm font-bold text-[#F3EFE6] flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#D4A853]" />
                طبيعة الكف ({reading.elementType})
              </h4>
              <p className="text-sm text-[#A39A8A] leading-relaxed">{reading.elementSummary}</p>
            </div>
            <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-5 space-y-2">
              <h4 className="text-sm font-bold text-[#F3EFE6] flex items-center gap-2">
                <Heart className="w-4 h-4 text-[#E59A7B]" />
                الأسلوب العاطفي
              </h4>
              <p className="text-sm text-[#A39A8A] leading-relaxed">{reading.loveStyle}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Mounts */}
      {reading.mounts.length > 0 && (
        <section className="space-y-4">
          <h3 className="font-display text-2xl font-bold text-[#F3EFE6]">هضاب الكف المرصودة</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {reading.mounts.map((m, idx) => (
              <div
                key={idx}
                className="bg-[#161411] border border-[#2A251D] rounded-2xl p-5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-bold text-[#F3EFE6]">{m.nameAr}</span>
                  <span className="text-xs text-[#D4A853]">{m.prominence}</span>
                </div>
                <p className="text-xs text-[#A39A8A] leading-relaxed">{m.meaning}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Strengths, Career & Guidance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
        <div className="space-y-3 border-t border-[#2A251D] pt-5">
          <h4 className="text-sm font-bold text-[#D4A853]">نقاط القوة البارزة</h4>
          <ul className="space-y-2 text-sm text-[#D7D0C2] leading-relaxed">
            {reading.strengths.map((s, i) => (
              <li key={i}>{i + 1}. {s}</li>
            ))}
          </ul>
        </div>
        <div className="space-y-3 border-t border-[#2A251D] pt-5">
          <h4 className="text-sm font-bold text-[#D4A853] flex items-center gap-1.5">
            <Briefcase className="w-4 h-4" />
            مجالات مهنية ملائمة
          </h4>
          <ul className="space-y-2 text-sm text-[#D7D0C2] leading-relaxed">
            {reading.careerPaths.map((c, i) => (
              <li key={i}>· {c}</li>
            ))}
          </ul>
        </div>
        <div className="space-y-3 border-t border-[#2A251D] pt-5">
          <h4 className="text-sm font-bold text-[#D4A853]">توجيهات وتأمل عملي</h4>
          <ul className="space-y-2 text-sm text-[#D7D0C2] leading-relaxed">
            {reading.guidance.map((g, i) => (
              <li key={i}>· {g}</li>
            ))}
          </ul>
        </div>
      </div>

      {reading.specialMarks.length > 0 && (
        <div className="border-t border-[#2A251D] pt-5 space-y-2">
          <h4 className="text-sm font-bold text-[#F3EFE6]">علامات وخطوط ثانوية ملحوظة</h4>
          <p className="text-sm text-[#A39A8A] leading-relaxed">
            {reading.specialMarks.join(' · ')}
          </p>
        </div>
      )}

      <p className="text-xs text-[#7E7668] leading-relaxed pt-4 border-t border-[#2A251D]">
        ملاحظة معرفية: قراءة الكف في هذا التطبيق مخصصة للتأمل الشخصي، فهم الميول، والترفيه الثقافي، وليست تنبؤاً علمياً قاطعاً بالغيب أو تشخيصاً طبياً.
      </p>
    </div>
  );
};
