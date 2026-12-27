import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Camera,
  CreditCard,
  GitCompareArrows,
  History,
  LogOut,
  MessageCircle,
  MessageSquareText,
  Phone,
  ScanLine,
  ShieldCheck,
  Trash2,
  AlertCircle,
  ArrowLeft,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AIChatPanel } from './components/AIChatPanel';
import { CompareView } from './components/CompareView';
import { PalmScanner } from './components/PalmScanner';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { ReadingReport } from './components/ReadingReport';
import { SubscriptionPanel } from './components/SubscriptionModal';
import {
  auth,
  deletePalmReading,
  ensureUserProfile,
  hasActivePaidSubscription,
  isUserAdmin,
  loadUserReadings,
  logOut,
  recordChatUsage,
  recordReadingUsage,
  savePalmReading,
  signInWithGoogle,
} from './lib/firebase';
import { CompressedImage } from './lib/imageUtils';
import {
  ChatMessage,
  DEVELOPER_INFO,
  HandSide,
  PalmReadingResult,
  UserProfile,
} from './types';

type ViewTab = 'scan' | 'chat' | 'history' | 'compare' | 'subscription' | 'admin';

const HERO_IMG = '/src/assets/images/hero_palm_sanctuary_1798384324406.jpg';
const GUIDE_IMG = '/src/assets/images/palm_scan_guide_1798384324380.jpg';
const ELEMENTS_IMG = '/src/assets/images/elements_editorial_1798384325781.jpg';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ViewTab>('scan');
  const [showSubModal, setShowSubModal] = useState(false);

  const [readings, setReadings] = useState<PalmReadingResult[]>([]);
  const [activeReading, setActiveReading] = useState<PalmReadingResult | null>(null);
  const [activePhotoUrl, setActivePhotoUrl] = useState<string | null>(null);
  const [showReport, setShowReport] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      if (nextUser) {
        try {
          const [prof, savedReadings] = await Promise.all([
            ensureUserProfile({
              uid: nextUser.uid,
              email: nextUser.email,
              displayName: nextUser.displayName,
            }),
            loadUserReadings(nextUser.uid),
          ]);
          setProfile(prof);
          setReadings(savedReadings);
          if (savedReadings.length > 0 && !activeReading) {
            setActiveReading(savedReadings[0]);
          }
        } catch (err) {
          console.error('Failed to load profile:', err);
          setAuthError('تعذر تحميل بيانات الحساب. يرجى تحديث الصفحة والمحاولة مجدداً.');
        }
      } else {
        setProfile(null);
        setReadings([]);
        setActiveReading(null);
        setActivePhotoUrl(null);
        setShowReport(false);
        setChatMessages([]);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isAdmin = isUserAdmin(user?.email);
  const isPaid = hasActivePaidSubscription(profile);
  const remainingFreeReadings = isPaid
    ? null
    : Math.max(0, DEVELOPER_INFO.trialReadingsLimit - (profile?.trialReadingsUsed ?? 0));
  const remainingFreeChats = isPaid
    ? null
    : Math.max(0, DEVELOPER_INFO.trialChatLimit - (profile?.trialChatMessagesUsed ?? 0));

  const canScan = !!profile && (isPaid || (remainingFreeReadings ?? 0) > 0);
  const canChat = !!profile && (isPaid || (remainingFreeChats ?? 0) > 0);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';

      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية. اضغط مرة أخرى للمحاولة.');
        return;
      }
      if (code === 'auth/popup-blocked') {
        setAuthError('المتصفح منع النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة ثم إعادة المحاولة.');
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        setAuthError('هذا النطاق غير مضاف في قائمة النطاقات المصرح بها داخل إعدادات المصادقة.');
        return;
      }
      console.error('Sign in failed:', err);
      setAuthError('لم يكتمل تسجيل الدخول. يرجى المحاولة مرة أخرى.');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setActiveTab('scan');
  };

  const handleAnalyzePalm = async (
    image: CompressedImage,
    handSide: HandSide,
    label: string,
  ) => {
    if (!profile) return;
    if (!canScan) {
      setShowSubModal(true);
      return;
    }

    setIsAnalyzing(true);
    setAnalysisError(null);

    try {
      const response = await fetch('/api/palm/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: image.base64,
          mimeType: image.mimeType,
          handSide,
          label,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'تعذر تحليل صورة الكف.');
      }

      const raw = data.reading;
      const saved = await savePalmReading(profile.uid, {
        label,
        handSide,
        elementType: raw.elementType || 'غير محدد',
        elementSummary: raw.elementSummary || '',
        personalityHeadline: raw.personalityHeadline || 'قراءة الكف الشخصية',
        overallSummary: raw.overallSummary || '',
        loveStyle: raw.loveStyle || '',
        imageQualityNote: raw.imageQualityNote || '',
        lines: Array.isArray(raw.lines) ? raw.lines : [],
        mounts: Array.isArray(raw.mounts) ? raw.mounts : [],
        specialMarks: Array.isArray(raw.specialMarks) ? raw.specialMarks : [],
        strengths: Array.isArray(raw.strengths) ? raw.strengths : [],
        careerPaths: Array.isArray(raw.careerPaths) ? raw.careerPaths : [],
        guidance: Array.isArray(raw.guidance) ? raw.guidance : [],
      });

      const updatedProfile = await recordReadingUsage(profile);
      setProfile(updatedProfile);
      setReadings((prev) => [saved, ...prev]);
      setActiveReading(saved);
      setActivePhotoUrl(image.dataUrl);
      setChatMessages([]);
      setShowReport(true);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'حدث خطأ أثناء قراءة الكف. يرجى المحاولة مرة أخرى.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDeleteReading = async (readingId: string) => {
    if (!profile) return;
    try {
      await deletePalmReading(profile.uid, readingId);
      setReadings((prev) => prev.filter((r) => r.id !== readingId));
      if (activeReading?.id === readingId) {
        setActiveReading(null);
        setActivePhotoUrl(null);
        setShowReport(false);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleConsumeFreeChat = async () => {
    if (!profile || isPaid) return;
    try {
      const updated = await recordChatUsage(profile);
      setProfile(updated);
    } catch (err) {
      console.error(err);
    }
  };

  const subscriptionStatusText = () => {
    if (!profile) return '';
    if (isAdmin) return 'حساب المطور (صلاحية كاملة)';
    if (isPaid) {
      const exp = new Date(profile.subscriptionExpiresAtMs).toLocaleDateString('ar-EG');
      const tier = profile.subscriptionTier === 'yearly' ? 'سنوي' : 'شهري';
      return `اشتراك ${tier} سارٍ حتى ${exp}`;
    }
    return `تجربة مجانية · متبقٍ ${remainingFreeReadings} قراءة و ${remainingFreeChats} رسائل`;
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0D0C0A] flex items-center justify-center">
        <div className="text-center space-y-3">
          <h1 className="font-display text-3xl font-bold text-[#D4A853]">بصيرة الكف</h1>
          <p className="text-xs text-[#A39A8A]">جاري التحضير...</p>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-[#0D0C0A] text-[#F3EFE6] flex flex-col">
      {/* Top Bar — 3-Zone Contract */}
      <header className="sticky top-0 z-30 h-14 bg-[#0D0C0A]/90 backdrop-blur-md border-b border-[#221E18] px-4 lg:px-8 flex items-center justify-between gap-8">
        <button
          onClick={() => {
            setActiveTab('scan');
            setShowReport(false);
          }}
          className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#D4A853] whitespace-nowrap shrink-0 cursor-pointer"
        >
          بصيرة الكف
        </button>

        {user ? (
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#A39A8A]">
            <button
              onClick={() => {
                setActiveTab('scan');
                setShowReport(false);
              }}
              className={`hover:text-[#F3EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'scan' ? 'text-[#F3EFE6]' : ''
              }`}
            >
              فحص الكف
            </button>
            <button
              onClick={() => setActiveTab('chat')}
              className={`hover:text-[#F3EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'chat' ? 'text-[#F3EFE6]' : ''
              }`}
            >
              المناقشة
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`hover:text-[#F3EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'history' ? 'text-[#F3EFE6]' : ''
              }`}
            >
              السجل
            </button>
            <button
              onClick={() => setActiveTab('compare')}
              className={`hover:text-[#F3EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'compare' ? 'text-[#F3EFE6]' : ''
              }`}
            >
              مقارنة كفين
            </button>
            <button
              onClick={() => setActiveTab('subscription')}
              className={`hover:text-[#F3EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'subscription' ? 'text-[#F3EFE6]' : ''
              }`}
            >
              الاشتراك
            </button>
            {isAdmin && (
              <button
                onClick={() => setActiveTab('admin')}
                className={`hover:text-[#D4A853] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'admin' ? 'text-[#D4A853]' : 'text-[#D4A853]/80'
                }`}
              >
                لوحة الإدارة
              </button>
            )}
          </nav>
        ) : (
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#A39A8A]">
            <a href="#how" className="hover:text-[#F3EFE6] transition-colors whitespace-nowrap shrink-0">
              كيف يعمل
            </a>
            <a href="#elements" className="hover:text-[#F3EFE6] transition-colors whitespace-nowrap shrink-0">
              أنواع الأيدي
            </a>
            <a href="#plans" className="hover:text-[#F3EFE6] transition-colors whitespace-nowrap shrink-0">
              الاشتراكات
            </a>
          </nav>
        )}

        <div className="flex items-center gap-2.5 shrink-0">
          {!user ? (
            <button
              onClick={() => void handleSignIn()}
              className="min-h-[40px] px-4 rounded-lg bg-[#D4A853] text-[#0D0C0A] text-xs font-bold hover:bg-[#E1BA6D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              تسجيل الدخول
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab('subscription')}
                className="min-h-[40px] px-3.5 rounded-lg bg-[#1E1B16] border border-[#3A3122] text-xs font-medium text-[#F3EFE6] hover:border-[#D4A853] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isAdmin ? 'المطور' : isPaid ? 'اشتراك فعال' : 'ترقية الحساب'}
              </button>
              <button
                onClick={() => void handleSignOut()}
                aria-label="تسجيل الخروج"
                className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#A39A8A] hover:text-[#F3EFE6] hover:bg-[#1E1B16] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      {!user ? (
        <main className="flex-1">
          {/* Hero Split */}
          <section className="relative min-h-[76vh] flex items-center overflow-hidden border-b border-[#221E18]">
            <img
              src={HERO_IMG}
              alt="كف بشري واضح الخطوط تحت إضاءة دافئة"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-left opacity-70"
            />
            <div className="absolute inset-0 bg-gradient-to-l from-[#0D0C0A] via-[#0D0C0A]/85 to-[#0D0C0A]/25" />

            <div className="relative z-10 w-full max-w-6xl mx-auto px-5 lg:px-8 py-16">
              <div className="max-w-xl space-y-6">
                <p className="text-xs sm:text-sm text-[#D4A853] font-medium">
                  تحليل واقعي للكف · مناقشة تفاعلية بالذكاء الاصطناعي
                </p>
                <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold text-[#F3EFE6] leading-[1.2] text-balance">
                  اكتشف ملامح شخصيتك من خطوط كفك
                </h1>
                <p className="text-sm sm:text-base text-[#D7D0C2] leading-8">
                  صوّر كفك مباشرة بالكاميرا أو ارفع صورة واضحة، لتحصل على قراءة تفصيلية للخطوط الرئيسية والهضاب مع طبقة تفاعلية فوق صورتك، ثم ناقش كل تفصيل مع الذكاء الاصطناعي بالعربية.
                </p>

                {authError && (
                  <div className="bg-[#281A17] border border-[#5B322B] rounded-xl p-3 text-xs text-[#F4CFC7] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    onClick={() => void handleSignIn()}
                    className="min-h-[50px] px-7 rounded-xl bg-[#D4A853] text-[#0D0C0A] text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#E1BA6D] transition-colors cursor-pointer"
                  >
                    ابدأ التجربة المجانية الآن
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <PWAInstallButton />
                </div>

                <p className="text-xs text-[#8C8272]">
                  تشمل التجربة المجانية قراءة كف كاملة و5 رسائل مناقشة · تطوير {DEVELOPER_INFO.name}
                </p>
              </div>
            </div>
          </section>

          {/* How It Works */}
          <section id="how" className="max-w-6xl mx-auto px-5 lg:px-8 py-16 space-y-10">
            <div className="max-w-xl space-y-2">
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F3EFE6]">
                ثلاث خطوات لتجربة قراءة واقعية
              </h2>
              <p className="text-sm text-[#A39A8A]">
                مصمم خصيصاً للهاتف المحمول وأندرويد مع واجهة عربية سريعة وواضحة.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  num: '01',
                  title: 'تصوير الكف أو رفع صورة',
                  desc: 'افتح الكاميرا مع الدليل التوضيحي لمحاذاة يدك أو اختر صورة من معرض هاتفك مع تنبيه تلقائي لجودة الإضاءة.',
                },
                {
                  num: '02',
                  title: 'قراءة الخطوط والهضاب بدقة',
                  desc: 'تحديد نوع الكف، رسم طبقة تفاعلية فوق خطوط القلب والرأس والحياة والمصير، وتفسير الهضاب ونقاط القوة.',
                },
                {
                  num: '03',
                  title: 'مناقشة ذكية وصوتية',
                  desc: 'تحدث مع الذكاء الاصطناعي كتابةً أو بالصوت حول نتيجتك الخاصة، مع إمكانية حفظ القراءة وتصديرها كبطاقة أنيقة.',
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="bg-[#161411] border border-[#2A251D] rounded-2xl p-6 space-y-3"
                >
                  <p className="font-mono text-sm text-[#D4A853] tabular-nums">{step.num}</p>
                  <h3 className="font-display text-2xl font-bold text-[#F3EFE6]">{step.title}</h3>
                  <p className="text-sm text-[#A39A8A] leading-relaxed">{step.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Editorial Elements Banner */}
          <section id="elements" className="border-y border-[#221E18] bg-[#12100D]">
            <div className="max-w-6xl mx-auto px-5 lg:px-8 py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-6 relative min-h-[260px] rounded-2xl overflow-hidden border border-[#2A251D]">
                <img
                  src={ELEMENTS_IMG}
                  alt="رموز العناصر الأربعة في قراءة الكف"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </div>
              <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F3EFE6]">
                  تحليل متكامل لطباع اليد الأربعة
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
                  <div className="space-y-1">
                    <p className="font-bold text-[#D4A853]">اليد النارية</p>
                    <p className="text-[#A39A8A] leading-relaxed">
                      كف مستطيلة وأصابع أقصر، ترتبط بالحماس والمبادرة والقدرة القيادية.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-[#D4A853]">اليد الترابية</p>
                    <p className="text-[#A39A8A] leading-relaxed">
                      كف مربعة وخطوط واضحة عميقة، تدل على الثبات والعملية والاعتماد على النفس.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-[#D4A853]">اليد الهوائية</p>
                    <p className="text-[#A39A8A] leading-relaxed">
                      كف مربعة وأصابع طويلة رشيقة، تعكس الفضول الفكري ومهارات التواصل.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-[#D4A853]">اليد المائية</p>
                    <p className="text-[#A39A8A] leading-relaxed">
                      كف مستطيلة وخطوط دقيقة متعددة، ترتبط بالحساسية العاطفية والإبداع والحدس.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Plans & Developer Contact */}
          <section id="plans" className="max-w-6xl mx-auto px-5 lg:px-8 py-16">
            <SubscriptionPanel
              profile={null}
              onRedeemed={() => {}}
              onSignInPrompt={() => void handleSignIn()}
            />
          </section>
        </main>
      ) : (
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 lg:px-8 py-6 pb-24 lg:pb-12 space-y-6">
          {/* Subtle account status line */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#221E18] text-xs text-[#A39A8A]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[#F3EFE6] font-medium">
                مرحباً، {profile?.username || profile?.displayName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#D4A853] tabular-nums">{subscriptionStatusText()}</span>
            </div>
            <div className="flex items-center gap-3">
              {isAdmin && (
                <button
                  onClick={() => setActiveTab('admin')}
                  className="lg:hidden text-[#D4A853] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  الإدارة
                </button>
              )}
              <button
                onClick={() => setActiveTab('compare')}
                className="lg:hidden text-[#A39A8A] hover:text-[#F3EFE6] inline-flex items-center gap-1 cursor-pointer"
              >
                <GitCompareArrows className="w-3.5 h-3.5" />
                مقارنة
              </button>
            </div>
          </div>

          {analysisError && activeTab === 'scan' && (
            <div className="bg-[#281A17] border border-[#5B322B] rounded-xl p-4 flex items-start gap-2.5 text-sm text-[#F4CFC7]">
              <AlertCircle className="w-4 h-4 text-[#E58A7B] shrink-0 mt-0.5" />
              <p className="leading-relaxed">{analysisError}</p>
            </div>
          )}

          {activeTab === 'scan' && (
            showReport && activeReading ? (
              <div className="space-y-6">
                <button
                  onClick={() => setShowReport(false)}
                  className="text-sm text-[#D4A853] hover:text-[#E1BA6D] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  إجراء قراءة جديدة لكف آخر
                </button>
                <ReadingReport
                  reading={activeReading}
                  photoDataUrl={activePhotoUrl}
                  onOpenChat={() => setActiveTab('chat')}
                />
              </div>
            ) : (
              <PalmScanner
                onAnalyze={handleAnalyzePalm}
                isAnalyzing={isAnalyzing}
                canScan={canScan}
                onRequireSubscription={() => setShowSubModal(true)}
                guideImagePath={GUIDE_IMG}
              />
            )
          )}

          {activeTab === 'chat' && (
            <AIChatPanel
              activeReading={activeReading}
              messages={chatMessages}
              onMessagesChange={setChatMessages}
              canChat={canChat}
              remainingFreeMessages={remainingFreeChats}
              onConsumeFreeMessage={handleConsumeFreeChat}
              onRequireSubscription={() => setShowSubModal(true)}
            />
          )}

          {activeTab === 'history' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-3xl font-bold text-[#F3EFE6]">سجل قراءاتي</h2>
                <button
                  onClick={() => {
                    setActiveTab('scan');
                    setShowReport(false);
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[#D4A853] text-[#0D0C0A] text-xs font-bold cursor-pointer"
                >
                  قراءة جديدة
                </button>
              </div>

              {readings.length === 0 ? (
                <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-8 text-center space-y-2">
                  <p className="text-base font-bold text-[#F3EFE6]">لا توجد قراءات محفوظة بعد</p>
                  <p className="text-sm text-[#A39A8A]">
                    ابدأ بتصوير كفك من تبويب «الفحص» ليُحفظ التقرير هنا تلقائياً.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#2A251D] bg-[#161411] border border-[#2A251D] rounded-2xl overflow-hidden">
                  {readings.map((r) => (
                    <div
                      key={r.id}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#1B1813] transition-colors"
                    >
                      <button
                        onClick={() => {
                          setActiveReading(r);
                          setActivePhotoUrl(null);
                          setShowReport(true);
                          setActiveTab('scan');
                          setChatMessages([]);
                        }}
                        className="text-right space-y-1 flex-1 cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#A39A8A]">
                          <span className="text-[#D4A853] font-medium">{r.elementType}</span>
                          <span aria-hidden="true">·</span>
                          <span>{r.handSide === 'right' ? 'اليد اليمنى' : 'اليد اليسرى'}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {new Date(r.createdAtMs).toLocaleDateString('ar-EG')}
                          </span>
                        </div>
                        <p className="font-display text-xl font-bold text-[#F3EFE6]">{r.label}</p>
                        <p className="text-xs text-[#A39A8A] line-clamp-1">
                          {r.personalityHeadline}
                        </p>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => {
                            setActiveReading(r);
                            setChatMessages([]);
                            setActiveTab('chat');
                          }}
                          className="min-h-[40px] px-3 rounded-lg bg-[#0D0C0A] border border-[#2A251D] text-xs text-[#F3EFE6] hover:border-[#D4A853] cursor-pointer whitespace-nowrap"
                        >
                          مناقشة
                        </button>
                        <button
                          onClick={() => void handleDeleteReading(r.id)}
                          aria-label="حذف القراءة"
                          className="min-h-[40px] min-w-[40px] rounded-lg bg-[#281A17] border border-[#5B322B] text-[#E58A7B] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'compare' && (
            <CompareView
              readings={readings}
              isPaid={isPaid}
              onRequireSubscription={() => setActiveTab('subscription')}
            />
          )}

          {activeTab === 'subscription' && (
            <SubscriptionPanel
              profile={profile}
              onRedeemed={(updated) => setProfile(updated)}
              onSignInPrompt={() => void handleSignIn()}
            />
          )}

          {activeTab === 'admin' && isAdmin && user && <AdminDashboard adminUid={user.uid} />}
        </main>
      )}

      {/* Quiet Footer */}
      <footer className="border-t border-[#221E18] px-5 lg:px-8 py-8 pb-24 lg:pb-8 bg-[#0D0C0A]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8C8272]">
          <p>
            بصيرة الكف · تصميم وتطوير{' '}
            <span className="text-[#D4A853] font-medium">{DEVELOPER_INFO.name}</span>
          </p>
          <div className="flex items-center gap-4">
            <a
              href={DEVELOPER_INFO.telHref}
              className="hover:text-[#F3EFE6] inline-flex items-center gap-1.5 font-mono tabular-nums"
              dir="ltr"
            >
              <Phone className="w-3.5 h-3.5 text-[#D4A853]" />
              {DEVELOPER_INFO.phoneDisplay}
            </a>
            <a
              href={`https://wa.me/${DEVELOPER_INFO.whatsappNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#F3EFE6] inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#D4A853]" />
              واتساب
            </a>
          </div>
        </div>
      </footer>

      {/* Android-Style Fixed Bottom Navigation Bar (Mobile only) */}
      {user && (
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-[#0D0C0A]/95 backdrop-blur-md border-t border-[#221E18] grid grid-cols-4 items-center">
          {[
            { id: 'scan' as const, label: 'الفحص', icon: ScanLine },
            { id: 'chat' as const, label: 'المناقشة', icon: MessageSquareText },
            { id: 'history' as const, label: 'السجل', icon: History },
            { id: 'subscription' as const, label: 'الاشتراك', icon: CreditCard },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-[#D4A853]' : 'text-[#8C8272]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {showSubModal && (
        <SubscriptionPanel
          profile={profile}
          isModal
          onClose={() => setShowSubModal(false)}
          onRedeemed={(updated) => {
            setProfile(updated);
            setShowSubModal(false);
          }}
          onSignInPrompt={() => void handleSignIn()}
        />
      )}

      <OfflineBanner />
    </div>
  );
}
