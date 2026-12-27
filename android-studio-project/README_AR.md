# مشروع Android Studio الجاهز — بصيرة الكف

هذا المجلد (`android-studio-project`) هو مشروع أندرويد أصلي مكتمل بلغة **Kotlin** جاهز للفتح مباشرة داخل **Android Studio** وبناء ملف **APK** أو **AAB**.

---

## خطوات استخراج ملف APK (3 خطوات فقط)

1. **حدّث رابط التطبيق المنشور**:
   افتح الملف:
   `app/src/main/java/com/khaledghaia/baseeraalkaff/MainActivity.kt`
   واستبدل قيمة `APP_URL` برابط تطبيقك المنشور بعد الضغط على زر **Publish** داخل المنصة.

2. **افتح المشروع في Android Studio**:
   - افتح برنامج **Android Studio** ← **Open** ← اختر المجلد **`android-studio-project`**.
   - انتظر دقيقة واحدة حتى يكتمل **Gradle Sync**.

3. **ابنِ ملف APK**:
   - لتجربة سريعة: من القائمة العلوية اضغط **Build ← Build Bundle(s) / APK(s) ← Build APK(s)**.
     ستجد الملف في: `app/build/outputs/apk/debug/app-debug.apk`.
   - لنشر نسخة رسمية أو متجر Google Play: اضغط **Build ← Generate Signed Bundle / APK**.

---

## ما الذي يتضمنه المشروع؟
- أيقونات التطبيق الذهبية الأصلية بجميع مقاسات أندرويد (`mdpi` حتى `xxxhdpi`).
- دعم كامل للكاميرا الحية والميكروفون (`CAMERA` و `RECORD_AUDIO`) مع طلب الصلاحيات تلقائياً.
- دعم رفع صور الكف من معرض الهاتف (`onShowFileChooser`).
- فتح الاتصال (`0935733942`) وروابط واتساب داخل تطبيقات الهاتف الأصلية مباشرة.
- شاشة عدم اتصال عربية أنيقة مع زر إعادة المحاولة وسحب للتحديث (Swipe to Refresh).
- تنبيه مهمة حول تسجيل الدخول عبر Google: إذا رفضت Google تسجيل الدخول داخل WebView، استخدم حزمة **PWABuilder** (Trusted Web Activity) لتشغيل المصادقة عبر متصفح Chrome الأصلي بسلاسة كاملة.

---

تطوير: **المهندس خالد غية** · `0935733942`
