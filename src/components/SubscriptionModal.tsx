import React, { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  MessageCircle,
  Phone,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { redeemLicenseCode } from '../lib/firebase';
import { DEVELOPER_INFO, UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface SubscriptionModalProps {
  profile: UserProfile | null;
  onClose?: () => void;
  onRedeemed: (updated: UserProfile) => void;
  onSignInPrompt: () => void;
  isModal?: boolean;
}

export const SubscriptionPanel: React.FC<SubscriptionModalProps> = ({
  profile,
  onClose,
  onRedeemed,
  onSignInPrompt,
  isModal = false,
}) => {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(DEVELOPER_INFO.phoneDisplay);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onSignInPrompt();
      return;
    }
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const updated = await redeemLicenseCode(profile, code);
      setSuccess(
        `تم تفعيل اشتراكك (${updated.subscriptionTier === 'yearly' ? 'سنوي' : 'شهري'}) باسم المستخدم: ${updated.username}`,
      );
      setCode('');
      onRedeemed(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تفعيل الكود.');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappMsg = encodeURIComponent(
    `مرحباً ${DEVELOPER_INFO.name}، أرغب بالاشتراك في تطبيق بصيرة الكف (شهري أو سنوي).` +
      (profile?.email ? `\nحسابي: ${profile.email}` : ''),
  );

  const content = (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-3xl font-bold text-[#F3EFE6]">
            خطط الاشتراك وتفعيل الحساب
          </h2>
          <p className="text-sm text-[#A39A8A] leading-relaxed">
            ابدأ بتجربة مجانية كاملة لقراءة كفك مع 5 رسائل مناقشة، ثم اشترك شهرياً أو سنوياً عبر التواصل المباشر مع {DEVELOPER_INFO.name}.
          </p>
        </div>
        {isModal && onClose && (
          <button
            onClick={onClose}
            aria-label="إغلاق"
            className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-[#A39A8A] hover:text-[#F3EFE6] hover:bg-[#221E18] shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#12100D] border border-[#2A251D] rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <p className="text-xs text-[#A39A8A]">الباقة الشهرية</p>
            <h3 className="font-display text-2xl font-bold text-[#F3EFE6]">اشتراك 30 يوماً</h3>
          </div>
          <ul className="space-y-2 text-sm text-[#D7D0C2]">
            <li>· قراءات كف غير محدودة بالكاميرا أو المعرض</li>
            <li>· مناقشة مفتوحة بالذكاء الاصطناعي مع الصوت</li>
            <li>· حفظ السجل الكامل وتصدير بطاقات PNG</li>
            <li>· ميزة مقارنة كفين والتوافق الشخصي</li>
          </ul>
          <a
            href={`https://wa.me/${DEVELOPER_INFO.whatsappNumber}?text=${encodeURIComponent(`مرحباً ${DEVELOPER_INFO.name}، أرغب بالاشتراك الشهري (30 يوماً) في تطبيق بصيرة الكف.${profile?.email ? `\nحسابي: ${profile.email}` : ''}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[46px] rounded-xl bg-[#1E1B16] border border-[#3A3122] text-[#F3EFE6] text-sm font-bold inline-flex items-center justify-center gap-2 hover:border-[#D4A853] transition-colors"
          >
            <MessageCircle className="w-4 h-4 text-[#D4A853]" />
            طلب الباقة الشهرية
          </a>
        </div>

        <div className="bg-[#1B1711] border border-[#D4A853] rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <p className="text-xs text-[#D4A853] font-medium">الأكثر توفيراً</p>
            <h3 className="font-display text-2xl font-bold text-[#F3EFE6]">اشتراك سنوي (365 يوماً)</h3>
          </div>
          <ul className="space-y-2 text-sm text-[#D7D0C2]">
            <li>· جميع مزايا الباقة الشهرية طوال العام</li>
            <li>· أولوية في التحديثات والميزات المستقبلية</li>
            <li>· اسم مستخدم مخصص وكود تفعيل مباشر</li>
            <li>· دعم فني مباشر من {DEVELOPER_INFO.name}</li>
          </ul>
          <a
            href={`https://wa.me/${DEVELOPER_INFO.whatsappNumber}?text=${encodeURIComponent(`مرحباً ${DEVELOPER_INFO.name}، أرغب بالاشتراك السنوي (365 يوماً) في تطبيق بصيرة الكف.${profile?.email ? `\nحسابي: ${profile.email}` : ''}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[46px] rounded-xl bg-[#D4A853] text-[#0D0C0A] text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#E1BA6D] transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            طلب الباقة السنوية
          </a>
        </div>
      </div>

      {/* Contact Developer Card */}
      <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[#A39A8A]">المبرمج المسؤول عن التفعيل وإصدار الحسابات</p>
          <p className="font-display text-2xl font-bold text-[#F3EFE6]">{DEVELOPER_INFO.name}</p>
          <p className="font-mono text-base text-[#D4A853] tabular-nums" dir="ltr">
            {DEVELOPER_INFO.phoneDisplay}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <a
            href={DEVELOPER_INFO.telHref}
            className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-[#1E1B16] border border-[#3A3122] text-[#F3EFE6] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:border-[#D4A853] whitespace-nowrap"
          >
            <Phone className="w-3.5 h-3.5 text-[#D4A853]" />
            اتصال
          </a>
          <a
            href={`https://wa.me/${DEVELOPER_INFO.whatsappNumber}?text=${whatsappMsg}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-[#1E1B16] border border-[#3A3122] text-[#F3EFE6] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:border-[#D4A853] whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5 text-[#D4A853]" />
            واتساب
          </a>
          <button
            type="button"
            onClick={handleCopyPhone}
            className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-[#1E1B16] border border-[#3A3122] text-[#F3EFE6] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:border-[#D4A853] whitespace-nowrap cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#85C49E]" />
                تم النسخ
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#D4A853]" />
                نسخ الرقم
              </>
            )}
          </button>
        </div>
      </div>

      {/* Redeem Access Code */}
      <form
        onSubmit={handleRedeem}
        className="bg-[#161411] border border-[#2A251D] rounded-2xl p-5 space-y-4"
      >
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-[#F3EFE6] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#D4A853]" />
            لديك كود تفعيل من {DEVELOPER_INFO.name}؟
          </h3>
          <p className="text-xs text-[#A39A8A]">
            أدخل الكود الذي حصلت عليه لتفعيل اشتراكك الشهري أو السنوي فوراً على حسابك.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            dir="ltr"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="KH-M-XXXXXXXX"
            maxLength={40}
            className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#0D0C0A] border border-[#2A251D] text-sm font-mono text-[#F3EFE6] placeholder:text-[#6B6357] focus:outline-none focus:border-[#D4A853] text-center sm:text-left"
          />
          <button
            type="submit"
            disabled={submitting || !code.trim()}
            className="min-h-[46px] px-6 rounded-xl bg-[#D4A853] text-[#0D0C0A] text-sm font-bold whitespace-nowrap hover:bg-[#E1BA6D] transition-colors disabled:opacity-45 cursor-pointer"
          >
            {submitting ? 'جاري التفعيل...' : 'تفعيل الحساب'}
          </button>
        </div>

        {error && (
          <div className="bg-[#281A17] border border-[#5B322B] rounded-xl p-3 flex items-start gap-2 text-xs text-[#F4CFC7]">
            <AlertCircle className="w-4 h-4 text-[#E58A7B] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="bg-[#16261D] border border-[#2E5940] rounded-xl p-3 flex items-start gap-2 text-xs text-[#BFE5CE]">
            <CheckCircle2 className="w-4 h-4 text-[#85C49E] shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}
      </form>

      {!isModal && (
        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#2A251D]">
          <p className="text-xs text-[#A39A8A]">
            يمكنك تثبيت بصيرة الكف كتطبيق مستقل على شاشة هاتفك الأندرويد لفتحه بملء الشاشة.
          </p>
          <PWAInstallButton />
        </div>
      )}
    </div>
  );

  if (!isModal) return content;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#161411] border border-[#2A251D] rounded-t-3xl sm:rounded-2xl p-6 max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#3A3122] rounded-full mx-auto mb-4 sm:hidden" />
        {content}
      </div>
    </div>
  );
};
