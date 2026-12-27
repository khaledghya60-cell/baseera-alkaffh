# دليل تحويل تطبيق «بصيرة الكف» إلى ملف APK لأندرويد

هذا المشروع مهيأ بالكامل كـ **تطبيق ويب تقدمي (PWA)** مع أيقونات أندرويد عالية الدقة (`192x192` و `512x512` و `maskable 512x512`) وملف `capacitor.config.json`.

---

## الطريقة الأولى: الأسرع (خلال دقيقتين عبر PWABuilder)
مناسبة لإنتاج ملف **`.apk`** جاهز للإرسال والتثبيت وملف **`.aab`** لمتجر Google Play بدون برمجة أو Android Studio:

1. انشر التطبيق من زر **Publish** داخل AI Studio لتحصل على الرابط العام الفعّال (`https://...`).
2. افتح الموقع المجاني: **https://www.pwabuilder.com**
3. الصق رابط التطبيق المنشور واضغط **Start**.
4. بعد ظهور نتيجة الفحص، اضغط **Package for stores** ← اختر **Android**.
5. أدخل بيانات التطبيق:
   - **Package ID**: `com.khaledghaia.baseeraalkaff`
   - **App name**: `بصيرة الكف`
   - **Display mode**: `standalone`
6. اضغط **Generate** ثم **Download Package**.
7. داخل الملف المضغوط ستجد:
   - **`app-release-signed.apk`** ← للتثبيت المباشر على أي هاتف أندرويد.
   - **`app-release-bundle.aab`** ← للرفع على متجر Google Play Console.

> لإخفاء شريط المتصفح نهائياً داخل APK، ارفع ملف `assetlinks.json` الموجود في حزمة PWABuilder إلى المسار `public/.well-known/assetlinks.json` ثم أعد نشر التطبيق.

---

## الطريقة الثانية: بناء APK أصلي عبر Android Studio و Capacitor
إذا أردت تحكماً كاملاً بصلاحيات الكاميرا الأصلية وبناء التطبيق محلياً على جهازك:

1. صدّر المشروع إلى جهازك أو GitHub ثم ثبّت الحزم:
   ```bash
   npm install
   npm install @capacitor/core @capacitor/cli @capacitor/android
   ```
2. حدّث حقل `"url"` داخل `capacitor.config.json` برابط تطبيقك المنشور (لأن مسارات الذكاء الاصطناعي `/api/palm/*` تعمل على الخادم).
3. أنشئ مجلد أندرويد وافتحه في Android Studio:
   ```bash
   npx cap add android
   npx cap sync android
   npx cap open android
   ```
4. أضف إذن الكاميرا داخل `android/app/src/main/AndroidManifest.xml` إذا لم يكن مضافاً:
   ```xml
   <uses-permission android:name="android.permission.CAMERA" />
   <uses-permission android:name="android.permission.RECORD_AUDIO" />
   <uses-permission android:name="android.permission.INTERNET" />
   ```
5. من قائمة Android Studio اختر:
   **Build ← Build Bundle(s) / APK(s) ← Build APK(s)**
   ليتم توليد ملف `app-debug.apk` (أو **Generate Signed Bundle / APK** لتوقيع نسخة المتجر باسم **المهندس خالد غية**).

---

## التثبيت الفوري على أندرويد بدون ملف APK
يمكن لأي مستخدم فتح الرابط المنشور في متصفح Chrome والضغط على زر **«تثبيت كتطبيق على أندرويد»** داخل التطبيق ليُثبَّت فوراً بأيقونته الكاملة وبملء الشاشة.
