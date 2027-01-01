/** «تنزيل التطبيق»: نافذة التثبيت حيث يدعمها المتصفح، وإلا خطوات الإضافة للشاشة الرئيسية. */
import { useEffect, useState } from 'react';

interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }>; }
let offer: InstallEvent | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(f => f());
// قد يصل الحدث قبل ظهور أي شاشة، فنلتقطه مبكراً
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e as InstallEvent; changed(); });
window.addEventListener('appinstalled', () => { offer = null; changed(); });

const installed = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function InstallButton() {
  const [, setTick] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(() => { const f = () => setTick(n => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  if (installed()) return null;
  const install = async () => {
    if (!offer) return setHelp(!help);
    const o = offer; offer = null;
    await o.prompt(); await o.userChoice; changed();
  };
  return (
    <div className="install">
      <button className="btn wide" aria-expanded={offer ? undefined : help} onClick={install}>تنزيل التطبيق على الهاتف</button>
      {help && !offer && (
        <div className="panel">
          {ios() ? <ol><li>افتح الرابط في Safari.</li><li>اضغط زر المشاركة (مربع وفوقه سهم).</li><li>اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة».</li></ol>
            : <ol><li>افتح الرابط في Chrome.</li><li>اضغط قائمة النقاط الثلاث.</li><li>اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</li></ol>}
          <p className="muted">إذا فتحت الرابط من واتساب أو إنستغرام، افتحه في المتصفح أولاً.</p>
        </div>
      )}
    </div>
  );
}
