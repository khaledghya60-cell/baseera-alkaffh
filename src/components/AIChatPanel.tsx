import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Volume2, VolumeX, Lock } from 'lucide-react';
import { ChatMessage, DEVELOPER_INFO, PalmReadingResult } from '../types';

interface AIChatPanelProps {
  activeReading: PalmReadingResult | null;
  messages: ChatMessage[];
  onMessagesChange: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  canChat: boolean;
  remainingFreeMessages: number | null; // null = unlimited paid
  onConsumeFreeMessage: () => Promise<void>;
  onRequireSubscription: () => void;
}

const SUGGESTED_QUESTIONS = [
  'ما أبرز رسالة يحملها خط القلب في علاقاتي؟',
  'ما المجالات المهنية التي تناسب شخصيتي أكثر؟',
  'كيف أستثمر نقاط القوة الواضحة في خط الرأس؟',
  'هل هناك نصيحة عملية لتطوير ذاتي بناءً على كفي؟',
];

function buildReadingContext(reading: PalmReadingResult | null): string {
  if (!reading) return 'لا توجد قراءة كف محددة حالياً.';
  const linesText = reading.lines
    .map((l) => `- ${l.nameAr} (وضوح: ${l.clarity}، عمق: ${l.depth}): ${l.detailedReading}`)
    .join('\n');
  const mountsText = reading.mounts.map((m) => `- ${m.nameAr} (${m.prominence}): ${m.meaning}`).join('\n');
  return [
    `عنوان القراءة: ${reading.label} (${reading.handSide === 'right' ? 'اليمنى' : 'اليسرى'})`,
    `نوع اليد: ${reading.elementType} — ${reading.elementSummary}`,
    `العنوان الرئيسي: ${reading.personalityHeadline}`,
    `الملخص: ${reading.overallSummary}`,
    `الأسلوب العاطفي: ${reading.loveStyle}`,
    `الخطوط:\n${linesText}`,
    `الهضاب:\n${mountsText}`,
    `نقاط القوة: ${reading.strengths.join('، ')}`,
    `المجالات المهنية: ${reading.careerPaths.join('، ')}`,
    `علامات خاصة: ${reading.specialMarks.join('، ')}`,
  ].join('\n\n');
}

export const AIChatPanel: React.FC<AIChatPanelProps> = ({
  activeReading,
  messages,
  onMessagesChange,
  canChat,
  remainingFreeMessages,
  onConsumeFreeMessage,
  onRequireSubscription,
}) => {
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toggleVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('المتصفح لا يدعم الإدخال الصوتي حالياً.');
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'ar-SA';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onend = () => setIsListening(false);
    rec.onerror = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    setError(null);
    rec.start();
  };

  const toggleSpeak = (msg: ChatMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.text);
    utter.lang = 'ar-SA';
    utter.rate = 0.96;
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || isStreaming) return;
    if (!canChat) {
      onRequireSubscription();
      return;
    }

    setError(null);
    setInput('');
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
      timestampMs: Date.now(),
    };
    const assistantId = `a_${Date.now() + 1}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      timestampMs: Date.now(),
    };

    const historyForApi = [...messages, userMsg].slice(-16).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    onMessagesChange((prev) => [...prev, userMsg, assistantMsg]);
    setIsStreaming(true);

    try {
      const response = await fetch('/api/palm/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          readingContext: buildReadingContext(activeReading),
          messages: historyForApi,
        }),
      });

      if (!response.ok || !response.body) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || 'تعذر الاتصال بالمساعد الذكي.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const chunk of events) {
          const line = chunk.trim();
          if (!line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (dataStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(dataStr);
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.text) {
              accText += parsed.text;
              onMessagesChange((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, text: accText } : m)),
              );
            }
          } catch (e) {
            if (e instanceof Error && e.message && !e.message.includes('JSON')) {
              throw e;
            }
          }
        }
      }

      if (accText.trim()) {
        await onConsumeFreeMessage();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء المحادثة.';
      setError(msg);
      onMessagesChange((prev) => prev.filter((m) => m.id !== assistantId));
    } finally {
      setIsStreaming(false);
    }
  };

  if (!activeReading) {
    return (
      <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-8 text-center space-y-3">
        <h3 className="font-display text-2xl font-bold text-[#F3EFE6]">ابدأ بقراءة كفك أولاً</h3>
        <p className="text-sm text-[#A39A8A] max-w-md mx-auto leading-relaxed">
          بعد التقاط صورة الكف أو اختيار قراءة محفوظة من السجل، ستتمكن من مناقشة كل خط وهضبة مباشرة مع الذكاء الاصطناعي.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-[#161411] border border-[#2A251D] rounded-2xl flex flex-col h-[calc(100dvh-230px)] min-h-[460px] max-h-[760px] overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#2A251D] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-xl font-bold text-[#F3EFE6]">
            مناقشة قراءة: {activeReading.label}
          </h3>
          <p className="text-xs text-[#A39A8A]">
            {activeReading.handSide === 'right' ? 'اليد اليمنى' : 'اليد اليسرى'} · {activeReading.elementType}
          </p>
        </div>
        {remainingFreeMessages !== null && (
          <p className="text-xs text-[#D4A853] font-medium tabular-nums">
            المتبقي في التجربة: {remainingFreeMessages} من {DEVELOPER_INFO.trialChatLimit} رسائل
          </p>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.length === 0 && (
          <div className="space-y-4 py-4">
            <p className="text-sm text-[#D7D0C2] leading-relaxed">
              أهلاً بك. أنا جاهز لمناقشة تفاصيل قراءتك ({activeReading.personalityHeadline}). اسألني أي سؤال عن خطوط يدك، علاقاتك، أو ميولك المهنية:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendMessage(q)}
                  className="text-right p-3.5 rounded-xl bg-[#0D0C0A] border border-[#2A251D] text-xs sm:text-sm text-[#D7D0C2] hover:border-[#D4A853] hover:text-[#F3EFE6] transition-colors leading-relaxed cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-start' : 'items-end'}`}
          >
            <div
              className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-7 whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-[#D4A853] text-[#0D0C0A] font-medium'
                  : 'bg-[#0D0C0A] border border-[#2A251D] text-[#F3EFE6]'
              }`}
            >
              {msg.text || (isStreaming ? 'جاري التفكير...' : '')}
            </div>
            {msg.role === 'assistant' && msg.text && (
              <button
                type="button"
                onClick={() => toggleSpeak(msg)}
                className="mt-1.5 text-xs text-[#8C8272] hover:text-[#D4A853] inline-flex items-center gap-1 cursor-pointer"
              >
                {speakingId === msg.id ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    إيقاف الصوت
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    استماع للرد
                  </>
                )}
              </button>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="mx-5 mb-3 bg-[#281A17] border border-[#5B322B] rounded-xl px-4 py-2.5 text-xs text-[#F4CFC7]">
          {error}
        </div>
      )}

      {/* Composer */}
      {!canChat ? (
        <div className="p-4 border-t border-[#2A251D] bg-[#12100D] flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-[#D7D0C2] flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#D4A853] shrink-0" />
            انتهت الرسائل المجانية. فعّل اشتراكك الشهري أو السنوي مع {DEVELOPER_INFO.name} للمناقشة المفتوحة.
          </p>
          <button
            type="button"
            onClick={onRequireSubscription}
            className="min-h-[44px] px-5 rounded-xl bg-[#D4A853] text-[#0D0C0A] text-sm font-bold whitespace-nowrap cursor-pointer"
          >
            تفعيل الاشتراك
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-3 sm:p-4 border-t border-[#2A251D] bg-[#12100D] flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleVoiceInput}
            aria-label={isListening ? 'إيقاف التسجيل' : 'سؤال بالصوت'}
            className={`min-h-[46px] min-w-[46px] rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isListening
                ? 'bg-[#D4A853] border-[#D4A853] text-[#0D0C0A]'
                : 'bg-[#161411] border-[#2A251D] text-[#A39A8A] hover:text-[#F3EFE6]'
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={1000}
            placeholder="اكتب سؤالك حول قراءة الكف..."
            className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#0D0C0A] border border-[#2A251D] text-sm text-[#F3EFE6] placeholder:text-[#6B6357] focus:outline-none focus:border-[#D4A853]"
          />

          <button
            type="submit"
            disabled={!input.trim() || isStreaming}
            aria-label="إرسال"
            className="min-h-[46px] min-w-[46px] rounded-xl bg-[#D4A853] text-[#0D0C0A] flex items-center justify-center shrink-0 hover:bg-[#E1BA6D] transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Send className="w-4 h-4 -scale-x-100" />
          </button>
        </form>
      )}
    </div>
  );
};
