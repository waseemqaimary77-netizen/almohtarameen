# المحترمين | AL MOHTARAMEEN

منصة ألعاب خاصة بمجموعة المحترمين. اللعبة المتاحة: مافيا المحترمين.

## البنية
- `src/` الواجهة (React + TypeScript + Tailwind).
- `src/game/` قواعد اللعبة، ويستخدمها الخادم.
- `supabase/functions/api/` الخادم: الحسابات والغرف والمباراة والإدارة.
- `supabase/migrations/` الجداول. لا يقرأ المتصفح أي جدول مباشرة.

## التشغيل
    npm install
    npm run dev

## النشر
الواجهة على Vercel (إطار Vite). الخادم:

    npx supabase functions deploy api --no-verify-jwt

## رمز المشرف
أول تسجيل لشخصية المشرف يطلب رمزاً. بصمته SHA-256 (للرمز بأحرف كبيرة) محفوظة في `app_config` بالمفتاح `admin_code_hash`، والرمز نفسه لا يوضع في المستودع.

## ملاحظات
- حالة المنصة محفوظة في صف JSON واحد بقفل تفاؤلي، وهذا مناسب لمجموعة صغيرة.
- صوت البداية: ضع `public/sounds/game-start.mp3`.
