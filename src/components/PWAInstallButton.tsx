import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'header' | 'inline' }> = ({
  variant = 'inline',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  if (variant === 'header') {
    return (
      <>
        <button
          onClick={handleClick}
          className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#D4A853] text-[#0D0C0A] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#E1BA6D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          تثبيت التطبيق
        </button>
        {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
      </>
    );
  }

  return (
    <>
      <button
        onClick={handleClick}
        className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1E1B16] border border-[#3A3122] text-[#F3EFE6] text-sm font-medium inline-flex items-center justify-center gap-2 hover:border-[#D4A853] hover:text-[#D4A853] transition-colors whitespace-nowrap cursor-pointer"
      >
        <Smartphone className="w-4 h-4 text-[#D4A853]" />
        تثبيت كتطبيق على أندرويد
      </button>
      {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
    </>
  );
};

const InstallGuideModal: React.FC<{ isIOS: boolean; onClose: () => void }> = ({
  isIOS,
  onClose,
}) => (
  <div
    className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
    onClick={onClose}
  >
    <div
      className="w-full max-w-md bg-[#161411] border border-[#2A251D] rounded-t-3xl sm:rounded-2xl p-6 space-y-5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="w-10 h-1 bg-[#3A3122] rounded-full mx-auto sm:hidden" />
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-display text-2xl font-bold text-[#F3EFE6]">
            {isIOS ? 'التثبيت على iPhone' : 'التثبيت على هاتف أندرويد'}
          </h3>
          <p className="text-xs text-[#A39A8A] mt-1">
            يعمل تطبيق بصيرة الكف بكامل ميزاته كتطبيق مستقل على شاشتك الرئيسية
          </p>
        </div>
        <button
          onClick={onClose}
          aria-label="إغلاق"
          className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#A39A8A] hover:text-[#F3EFE6] hover:bg-[#221E18] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {isIOS ? (
        <ol className="space-y-3 text-sm text-[#D7D0C2] leading-relaxed">
          <li>1. اضغط على زر المشاركة (Share) أسفل متصفح Safari.</li>
          <li>2. مرر للأسفل واختر «إضافة إلى الشاشة الرئيسية».</li>
          <li>3. اضغط «إضافة» ليظهر تطبيق بصيرة الكف على هاتفك.</li>
        </ol>
      ) : (
        <ol className="space-y-3 text-sm text-[#D7D0C2] leading-relaxed">
          <li>1. افتح قائمة المتصفح Chrome (النقاط الثلاث في الأعلى).</li>
          <li>2. اختر «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية».</li>
          <li>3. أكّد التثبيت ليُفتح التطبيق بملء الشاشة مثل تطبيقات أندرويد.</li>
        </ol>
      )}

      <button
        onClick={onClose}
        className="w-full min-h-[46px] rounded-xl bg-[#D4A853] text-[#0D0C0A] font-bold text-sm hover:bg-[#E1BA6D] transition-colors cursor-pointer"
      >
        فهمت
      </button>
    </div>
  </div>
);

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-4 right-4 sm:right-auto sm:w-auto z-50 bg-[#2A2013] border border-[#6E5424] text-[#F3EFE6] rounded-xl px-4 py-2.5 text-xs flex items-center gap-2 shadow-lg">
      <WifiOff className="w-4 h-4 text-[#D4A853] shrink-0" />
      <span>لا يوجد اتصال بالإنترنت — يمكنك تصفح القراءات المحفوظة مؤقتاً.</span>
    </div>
  );
};
