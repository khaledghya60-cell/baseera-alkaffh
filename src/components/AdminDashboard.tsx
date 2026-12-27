import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
  MessageCircle,
} from 'lucide-react';
import {
  adminCreateLicenseCode,
  adminListAllCodes,
  adminListAllUsers,
  adminRevokeCode,
  adminSetUserPlan,
} from '../lib/firebase';
import { DEVELOPER_INFO, LicenseCode, SubscriptionTier, UserProfile } from '../types';

interface AdminDashboardProps {
  adminUid: string;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ adminUid }) => {
  // Server-verified passcode gate (token held in React memory only)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [passcodeConfigured, setPasscodeConfigured] = useState<boolean | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [passcodeBusy, setPasscodeBusy] = useState(false);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  const [tab, setTab] = useState<'codes' | 'users'>('codes');
  const [codes, setCodes] = useState<LicenseCode[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New code form
  const [newUsername, setNewUsername] = useState('');
  const [planType, setPlanType] = useState<'monthly' | 'yearly'>('monthly');
  const [note, setNote] = useState('');
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const res = await fetch('/api/admin/passcode-status');
        const data = await res.json();
        if (active) setPasscodeConfigured(Boolean(data.configured));
      } catch {
        if (active) {
          setPasscodeConfigured(true);
          setPasscodeError('تعذر الاتصال بخادم التحقق حالياً.');
        }
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, []);

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasscodeError(null);

    if (passcodeInput.length < 6) {
      setPasscodeError('يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.');
      return;
    }

    if (passcodeConfigured === false && passcodeInput !== confirmPasscode) {
      setPasscodeError('كلمتا المرور غير متطابقتين.');
      return;
    }

    setPasscodeBusy(true);
    try {
      const endpoint =
        passcodeConfigured === false ? '/api/admin/setup-passcode' : '/api/admin/verify-passcode';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passcodeInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPasscodeError(data.error || 'تعذر التحقق من كلمة المرور.');
        return;
      }
      setPasscodeConfigured(true);
      setAdminToken(String(data.token));
      setPasscodeInput('');
      setConfirmPasscode('');
    } catch {
      setPasscodeError('حدث خطأ في الاتصال بالخادم. يرجى المحاولة مجدداً.');
    } finally {
      setPasscodeBusy(false);
    }
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, u] = await Promise.all([adminListAllCodes(), adminListAllUsers()]);
      setCodes(c);
      setUsers(u);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل بيانات الإدارة.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (adminToken) {
      void loadData();
    }
  }, [adminToken]);

  const handleCreateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const created = await adminCreateLicenseCode(adminUid, newUsername, planType, note);
      setCodes((prev) => [created, ...prev]);
      setNewUsername('');
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء الكود.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopyInvite = async (code: LicenseCode) => {
    const planLabel = code.planType === 'yearly' ? 'سنوي (365 يوم)' : 'شهري (30 يوم)';
    const msg =
      `مرحباً، تم تفعيل اشتراكك في تطبيق بصيرة الكف من ${DEVELOPER_INFO.name}.\n` +
      `اسم المستخدم: ${code.assignedUsername}\n` +
      `الباقة: ${planLabel}\n` +
      `كود التفعيل: ${code.codeId}\n` +
      `افتح التطبيق وأدخل الكود في قسم «الاشتراك».`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(code.codeId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  const handleRevoke = async (codeId: string) => {
    try {
      await adminRevokeCode(codeId);
      setCodes((prev) => prev.map((c) => (c.codeId === codeId ? { ...c, status: 'revoked' } : c)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إيقاف الكود.');
    }
  };

  const handleSetUserTier = async (user: UserProfile, tier: SubscriptionTier) => {
    setUpdatingUid(user.uid);
    try {
      const updated = await adminSetUserPlan(user, tier);
      setUsers((prev) => prev.map((u) => (u.uid === user.uid ? updated : u)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث اشتراك المستخدم.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const unusedCount = codes.filter((c) => c.status === 'unused').length;
  const activePaidUsers = users.filter(
    (u) =>
      (u.subscriptionTier === 'monthly' || u.subscriptionTier === 'yearly') &&
      u.subscriptionExpiresAtMs > Date.now(),
  ).length;

  if (!adminToken) {
    const isSetupMode = passcodeConfigured === false;
    return (
      <div className="max-w-md mx-auto py-8">
        <form
          onSubmit={(e) => void handlePasscodeSubmit(e)}
          className="bg-[#161411] border border-[#2A251D] rounded-2xl p-6 sm:p-8 space-y-5"
        >
          <div className="space-y-2 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#1E1B16] border border-[#3A3122] flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5 text-[#D4A853]" />
            </div>
            <h2 className="font-display text-3xl font-bold text-[#F3EFE6]">
              {isSetupMode ? 'تعيين كلمة مرور الإدارة' : 'حماية لوحة الإدارة'}
            </h2>
            <p className="text-xs text-[#A39A8A] leading-relaxed">
              {passcodeConfigured === null
                ? 'جاري التحقق من حالة الحماية...'
                : isSetupMode
                  ? 'لم يتم تعيين كلمة مرور الإدارة في إعدادات الخادم بعد. يمكنك تعيينها الآن لبدء حماية اللوحة.'
                  : `أدخل كلمة مرور الإدارة الخاصة بـ ${DEVELOPER_INFO.name} لفتح لوحة التحكم وإدارة الاشتراكات.`}
            </p>
          </div>

          <div className="space-y-3">
            <div className="relative">
              <input
                type={showPasscode ? 'text' : 'password'}
                dir="ltr"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                required
                minLength={6}
                maxLength={128}
                autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                placeholder="••••••••"
                className="w-full min-h-[48px] pl-12 pr-4 rounded-xl bg-[#0D0C0A] border border-[#2A251D] text-sm font-mono text-[#F3EFE6] placeholder:text-[#6B6357] focus:outline-none focus:border-[#D4A853] text-center"
              />
              <button
                type="button"
                onClick={() => setShowPasscode((prev) => !prev)}
                aria-label={showPasscode ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="min-h-[44px] min-w-[44px] absolute left-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#A39A8A] hover:text-[#F3EFE6] cursor-pointer"
              >
                {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {isSetupMode && (
              <input
                type={showPasscode ? 'text' : 'password'}
                dir="ltr"
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                required
                minLength={6}
                maxLength={128}
                autoComplete="new-password"
                placeholder="تأكيد كلمة المرور"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0D0C0A] border border-[#2A251D] text-sm font-mono text-[#F3EFE6] placeholder:text-[#6B6357] focus:outline-none focus:border-[#D4A853] text-center"
              />
            )}
          </div>

          {passcodeError && (
            <div className="bg-[#281A17] border border-[#5B322B] rounded-xl p-3 flex items-start gap-2 text-xs text-[#F4CFC7]">
              <AlertCircle className="w-4 h-4 text-[#E58A7B] shrink-0 mt-0.5" />
              <span>{passcodeError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={passcodeBusy || passcodeConfigured === null}
            className="w-full min-h-[48px] rounded-xl bg-[#D4A853] text-[#0D0C0A] text-sm font-bold hover:bg-[#E1BA6D] transition-colors disabled:opacity-45 cursor-pointer"
          >
            {passcodeBusy
              ? 'جاري التحقق...'
              : isSetupMode
                ? 'حفظ كلمة المرور والدخول'
                : 'فتح لوحة الإدارة'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#2A251D]">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#F3EFE6] flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-[#D4A853]" />
            لوحة إدارة {DEVELOPER_INFO.name}
          </h2>
          <p className="text-xs text-[#A39A8A] mt-1">
            إصدار يوزرات وأكواد اشتراك شهرية وسنوية ومتابعة حالة المستخدمين
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="/baseera-android-studio.zip"
            download="baseera-android-studio.zip"
            className="min-h-[42px] px-4 rounded-xl bg-[#D4A853] text-[#0D0C0A] text-xs font-bold inline-flex items-center gap-2 hover:bg-[#E1BA6D] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            تحميل مشروع Android Studio
          </a>
          <button
            onClick={() => void loadData()}
            className="min-h-[42px] px-4 rounded-xl bg-[#1E1B16] border border-[#3A3122] text-xs font-medium text-[#F3EFE6] inline-flex items-center gap-2 hover:border-[#D4A853] whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            تحديث البيانات
          </button>
          <button
            onClick={() => setAdminToken(null)}
            className="min-h-[42px] px-4 rounded-xl bg-[#281A17] border border-[#5B322B] text-xs font-medium text-[#F4CFC7] inline-flex items-center gap-2 hover:border-[#E58A7B] whitespace-nowrap cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            قفل اللوحة
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-4">
          <p className="text-xs text-[#A39A8A]">المستخدمون</p>
          <p className="font-mono text-2xl font-bold text-[#F3EFE6] tabular-nums mt-1">
            {users.length}
          </p>
        </div>
        <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-4">
          <p className="text-xs text-[#A39A8A]">اشتراكات فعالة</p>
          <p className="font-mono text-2xl font-bold text-[#D4A853] tabular-nums mt-1">
            {activePaidUsers}
          </p>
        </div>
        <div className="bg-[#161411] border border-[#2A251D] rounded-2xl p-4">
          <p className="text-xs text-[#A39A8A]">أكواد جاهزة</p>
          <p className="font-mono text-2xl font-bold text-[#F3EFE6] tabular-nums mt-1">
            {unusedCount}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex gap-1 p-1 bg-[#161411] border border-[#2A251D] rounded-xl">
        <button
          onClick={() => setTab('codes')}
          className={`min-h-[40px] px-4 rounded-lg text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            tab === 'codes' ? 'bg-[#D4A853] text-[#0D0C0A] font-bold' : 'text-[#A39A8A]'
          }`}
        >
          <KeyRound className="w-4 h-4" />
          إصدار الأكواد واليوزرات
        </button>
        <button
          onClick={() => setTab('users')}
          className={`min-h-[40px] px-4 rounded-lg text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            tab === 'users' ? 'bg-[#D4A853] text-[#0D0C0A] font-bold' : 'text-[#A39A8A]'
          }`}
        >
          <Users className="w-4 h-4" />
          إدارة المستخدمين
        </button>
      </div>

      {error && (
        <div className="bg-[#281A17] border border-[#5B322B] rounded-xl p-3.5 text-xs text-[#F4CFC7]">
          {error}
        </div>
      )}

      {tab === 'codes' ? (
        <div className="space-y-6">
          {/* Create code form */}
          <form
            onSubmit={handleCreateCode}
            className="bg-[#161411] border border-[#2A251D] rounded-2xl p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-[#F3EFE6]">إنشاء يوزر وكود تفعيل جديد</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                required
                maxLength={60}
                placeholder="اسم المستخدم (مثال: ahmad_vip)"
                className="min-h-[46px] px-4 rounded-xl bg-[#0D0C0A] border border-[#2A251D] text-sm text-[#F3EFE6] placeholder:text-[#6B6357] focus:outline-none focus:border-[#D4A853]"
              />
              <select
                value={planType}
                onChange={(e) => setPlanType(e.target.value as 'monthly' | 'yearly')}
                className="min-h-[46px] px-4 rounded-xl bg-[#0D0C0A] border border-[#2A251D] text-sm text-[#F3EFE6] focus:outline-none focus:border-[#D4A853]"
              >
                <option value="monthly">اشتراك شهري (30 يوماً)</option>
                <option value="yearly">اشتراك سنوي (365 يوماً)</option>
              </select>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={120}
                placeholder="ملاحظة (رقم الزبون / الدفع)"
                className="min-h-[46px] px-4 rounded-xl bg-[#0D0C0A] border border-[#2A251D] text-sm text-[#F3EFE6] placeholder:text-[#6B6357] focus:outline-none focus:border-[#D4A853]"
              />
            </div>
            <button
              type="submit"
              disabled={creating || !newUsername.trim()}
              className="min-h-[46px] px-6 rounded-xl bg-[#D4A853] text-[#0D0C0A] text-sm font-bold hover:bg-[#E1BA6D] transition-colors disabled:opacity-45 cursor-pointer"
            >
              {creating ? 'جاري الإصدار...' : 'توليد كود تفعيل جديد'}
            </button>
          </form>

          {/* Codes list */}
          <div className="bg-[#161411] border border-[#2A251D] rounded-2xl overflow-hidden">
            {codes.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#8C8272]">
                لا توجد أكواد صادرة بعد. ابدأ بإنشاء أول كود من النموذج أعلاه.
              </p>
            ) : (
              <div className="divide-y divide-[#2A251D]">
                {codes.map((c) => {
                  const statusLabel =
                    c.status === 'unused'
                      ? 'متاح للتفعيل'
                      : c.status === 'redeemed'
                        ? 'مستخدم'
                        : 'موقوف';
                  const planLabel = c.planType === 'yearly' ? 'سنوي' : 'شهري';
                  return (
                    <div
                      key={c.codeId}
                      className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[#D4A853]" dir="ltr">
                            {c.codeId}
                          </span>
                          <span aria-hidden="true" className="text-[#4F473A]">·</span>
                          <span className="text-sm font-medium text-[#F3EFE6]">
                            {c.assignedUsername}
                          </span>
                          <span aria-hidden="true" className="text-[#4F473A]">·</span>
                          <span className="text-xs text-[#A39A8A]">{planLabel}</span>
                          <span aria-hidden="true" className="text-[#4F473A]">·</span>
                          <span
                            className={`text-xs font-medium ${
                              c.status === 'unused'
                                ? 'text-[#85C49E]'
                                : c.status === 'redeemed'
                                  ? 'text-[#D4A853]'
                                  : 'text-[#E58A7B]'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[#8C8272]">
                          {c.redeemedByEmail
                            ? `مفعّل لحساب: ${c.redeemedByEmail}`
                            : c.note || 'جاهز للإرسال للعميل عبر واتساب'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => void handleCopyInvite(c)}
                          className="min-h-[40px] px-3 rounded-lg bg-[#0D0C0A] border border-[#2A251D] text-xs text-[#F3EFE6] inline-flex items-center gap-1.5 hover:border-[#D4A853] cursor-pointer whitespace-nowrap"
                        >
                          {copiedId === c.codeId ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#85C49E]" />
                              نُسخت الرسالة
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-[#D4A853]" />
                              نسخ رسالة العميل
                            </>
                          )}
                        </button>
                        {c.status === 'unused' && (
                          <button
                            onClick={() => void handleRevoke(c.codeId)}
                            className="min-h-[40px] px-3 rounded-lg bg-[#281A17] border border-[#5B322B] text-xs text-[#F4CFC7] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            إيقاف
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-[#161411] border border-[#2A251D] rounded-2xl overflow-hidden">
          {users.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#8C8272]">لا يوجد مستخدمون مسجلون بعد.</p>
          ) : (
            <div className="divide-y divide-[#2A251D]">
              {users.map((u) => {
                const isActivePaid =
                  (u.subscriptionTier === 'monthly' || u.subscriptionTier === 'yearly') &&
                  u.subscriptionExpiresAtMs > Date.now();
                const expiry = u.subscriptionExpiresAtMs
                  ? new Date(u.subscriptionExpiresAtMs).toLocaleDateString('ar-EG')
                  : '—';
                const tierLabel =
                  u.subscriptionTier === 'yearly'
                    ? 'سنوي'
                    : u.subscriptionTier === 'monthly'
                      ? 'شهري'
                      : 'تجربة مجانية';

                return (
                  <div
                    key={u.uid}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-bold text-[#F3EFE6]">{u.displayName}</span>
                        {u.username && (
                          <>
                            <span className="text-[#4F473A]">·</span>
                            <span className="font-mono text-xs text-[#D4A853]">{u.username}</span>
                          </>
                        )}
                        <span className="text-[#4F473A]">·</span>
                        <span className="text-xs text-[#A39A8A]">{u.email}</span>
                      </div>
                      <p className="text-xs text-[#8C8272] tabular-nums">
                        الباقة: {tierLabel} ({isActivePaid ? `سارٍ حتى ${expiry}` : 'تجريبي / منتهي'}) · القراءات: {u.totalReadings} · رسائل التجربة: {u.trialChatMessagesUsed}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        disabled={updatingUid === u.uid}
                        onClick={() => void handleSetUserTier(u, 'monthly')}
                        className="min-h-[38px] px-3 rounded-lg bg-[#0D0C0A] border border-[#2A251D] text-xs text-[#F3EFE6] hover:border-[#D4A853] cursor-pointer whitespace-nowrap disabled:opacity-40"
                      >
                        تفعيل شهري
                      </button>
                      <button
                        disabled={updatingUid === u.uid}
                        onClick={() => void handleSetUserTier(u, 'yearly')}
                        className="min-h-[38px] px-3 rounded-lg bg-[#D4A853] text-[#0D0C0A] text-xs font-bold hover:bg-[#E1BA6D] cursor-pointer whitespace-nowrap disabled:opacity-40"
                      >
                        تفعيل سنوي
                      </button>
                      {u.subscriptionTier !== 'trial' && (
                        <button
                          disabled={updatingUid === u.uid}
                          onClick={() => void handleSetUserTier(u, 'trial')}
                          className="min-h-[38px] px-3 rounded-lg bg-[#281A17] border border-[#5B322B] text-xs text-[#F4CFC7] cursor-pointer whitespace-nowrap disabled:opacity-40"
                        >
                          إرجاع للتجربة
                        </button>
                      )}
                      <a
                        href={`https://wa.me/${DEVELOPER_INFO.whatsappNumber}?text=${encodeURIComponent(`تحديث حساب ${u.email} في تطبيق بصيرة الكف`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="مراسلة"
                        className="min-h-[38px] min-w-[38px] rounded-lg bg-[#0D0C0A] border border-[#2A251D] text-[#A39A8A] flex items-center justify-center hover:text-[#D4A853]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
