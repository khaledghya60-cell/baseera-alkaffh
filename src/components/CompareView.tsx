import React, { useState } from 'react';
import { GitCompareArrows, Lock } from 'lucide-react';
import { ComparisonResult, PalmReadingResult } from '../types';

interface CompareViewProps {
  readings: PalmReadingResult[];
  isPaid: boolean;
  onRequireSubscription: () => void;
}

export const CompareView: React.FC<CompareViewProps> = ({
  readings,
  isPaid,
  onRequireSubscription,
}) => {
  const [firstId, setFirstId] = useState(readings[0]?.id || '');
  const [secondId, setSecondId] = useState(readings[1]?.id || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ComparisonResult | null>(null);

  if (!isPaid) {
    return (
      <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-8 text-center space-y-4">
        <Lock className="w-8 h-8 text-[#D4A853] mx-auto" />
        <h3 className="font-display text-2xl font-bold text-[#F3EFE6]">
          ميزة مقارنة كفين والتوافق الشخصي
        </h3>
        <p className="text-sm text-[#A39A8A] max-w-md mx-auto leading-relaxed">
          هذه الميزة مخصصة للمشتركين في الباقة الشهرية أو السنوية، وتتيح لك مقارنة قراءتين محفوظتين لفهم الانسجام وأسلوب التواصل.
        </p>
        <button
          onClick={onRequireSubscription}
          className="min-h-[46px] px-6 rounded-xl bg-[#D4A853] text-[#0D0C0A] text-sm font-bold hover:bg-[#E1BA6D] cursor-pointer"
        >
          عرض خطط الاشتراك
        </button>
      </div>
    );
  }

  if (readings.length < 2) {
    return (
      <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-8 text-center space-y-3">
        <GitCompareArrows className="w-8 h-8 text-[#D4A853] mx-auto" />
        <h3 className="font-display text-2xl font-bold text-[#F3EFE6]">أضف قراءتين على الأقل</h3>
        <p className="text-sm text-[#A39A8A] max-w-md mx-auto leading-relaxed">
          لإجراء مقارنة بين كفين (أو بين يدك اليمنى واليسرى)، يرجى إجراء قراءتين وحفظهما في السجل أولاً.
        </p>
      </div>
    );
  }

  const handleCompare = async () => {
    const a = readings.find((r) => r.id === firstId);
    const b = readings.find((r) => r.id === secondId);
    if (!a || !b || a.id === b.id) {
      setError('يرجى اختيار قراءتين مختلفتين للمقارنة.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/palm/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          readingA: {
            label: a.label,
            handSide: a.handSide,
            elementType: a.elementType,
            personalityHeadline: a.personalityHeadline,
            overallSummary: a.overallSummary,
            loveStyle: a.loveStyle,
            strengths: a.strengths,
          },
          readingB: {
            label: b.label,
            handSide: b.handSide,
            elementType: b.elementType,
            personalityHeadline: b.personalityHeadline,
            overallSummary: b.overallSummary,
            loveStyle: b.loveStyle,
            strengths: b.strengths,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر إجراء المقارنة.');
      setResult(data.comparison as ComparisonResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء المقارنة.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-6 space-y-5">
        <div>
          <h3 className="font-display text-2xl font-bold text-[#F3EFE6]">مقارنة قراءتين</h3>
          <p className="text-xs text-[#A39A8A] mt-1">
            يمكنك مقارنة يدك اليمنى واليسرى أو مقارنة شخصيتين لاستكشاف نقاط الانسجام.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs text-[#A39A8A]">القراءة الأولى</label>
            <select
              value={firstId}
              onChange={(e) => setFirstId(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#0D0C0A] border border-[#2A251D] text-sm text-[#F3EFE6]"
            >
              {readings.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label} ({r.handSide === 'right' ? 'اليمنى' : 'اليسرى'} · {r.elementType})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-[#A39A8A]">القراءة الثانية</label>
            <select
              value={secondId}
              onChange={(e) => setSecondId(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#0D0C0A] border border-[#2A251D] text-sm text-[#F3EFE6]"
            >
              {readings.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label} ({r.handSide === 'right' ? 'اليمنى' : 'اليسرى'} · {r.elementType})
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <p className="text-xs text-[#F4CFC7] bg-[#281A17] border border-[#5B322B] rounded-xl p-3">
            {error}
          </p>
        )}

        <button
          onClick={() => void handleCompare()}
          disabled={loading}
          className="min-h-[46px] px-6 rounded-xl bg-[#D4A853] text-[#0D0C0A] text-sm font-bold inline-flex items-center gap-2 hover:bg-[#E1BA6D] disabled:opacity-45 cursor-pointer"
        >
          <GitCompareArrows className="w-4 h-4" />
          {loading ? 'جاري التحليل...' : 'ابدأ المقارنة الآن'}
        </button>
      </div>

      {result && (
        <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-6 space-y-5">
          <h4 className="font-display text-2xl font-bold text-[#D4A853]">
            {result.harmonyTitle}
          </h4>
          <p className="text-sm text-[#D7D0C2] leading-8">{result.summary}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#0D0C0A] border border-[#2A251D] rounded-xl p-4 space-y-1.5">
              <h5 className="text-sm font-bold text-[#F3EFE6]">أسلوب التواصل</h5>
              <p className="text-xs text-[#A39A8A] leading-relaxed">{result.communicationStyle}</p>
            </div>
            <div className="bg-[#0D0C0A] border border-[#2A251D] rounded-xl p-4 space-y-1.5">
              <h5 className="text-sm font-bold text-[#F3EFE6]">التوازن العاطفي</h5>
              <p className="text-xs text-[#A39A8A] leading-relaxed">{result.emotionalBalance}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#2A251D]">
            <div className="space-y-2">
              <h5 className="text-sm font-bold text-[#D4A853]">نقاط انسجام مشتركة</h5>
              <ul className="space-y-1.5 text-sm text-[#D7D0C2]">
                {result.sharedStrengths.map((s, i) => (
                  <li key={i}>· {s}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <h5 className="text-sm font-bold text-[#D4A853]">نصائح لتفاهم أعمق</h5>
              <ul className="space-y-1.5 text-sm text-[#D7D0C2]">
                {result.growthAdvice.map((g, i) => (
                  <li key={i}>· {g}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
