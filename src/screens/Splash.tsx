/** الافتتاحية: تظهر مرة واحدة لكل فتح للتطبيق. اللمس بعد ثانيتين يتخطاها. */
import { useEffect, useState } from 'react';
import emblem from '../assets/emblem.jpg';
import backdrop from '../assets/backdrop.jpg';

export function Splash({ onDone }: { onDone: () => void }) {
  const [ready, setReady] = useState(false);
  const [skippable, setSkippable] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 3000); return () => clearTimeout(t); }, []); // إن تأخرت الصورة
  useEffect(() => {
    if (!ready) return;
    const timers = [setTimeout(() => setSkippable(true), 2000), setTimeout(() => setLeaving(true), 7000)];
    return () => timers.forEach(clearTimeout);
  }, [ready]);
  useEffect(() => { if (!leaving) return; const t = setTimeout(onDone, 700); return () => clearTimeout(t); }, [leaving]);
  return (
    <div className={['splash', ready ? 'go' : '', leaving ? 'bye' : ''].join(' ')} onClick={() => skippable && setLeaving(true)}>
      <div className="splash-city" style={{ backgroundImage: `url(${backdrop})` }} />
      <img className="splash-logo" src={emblem} alt="الواد المحترمين" onLoad={() => setReady(true)} />
      <div className="splash-words">
        <p className="s1">أهلاً بك في الواد…</p>
        <p className="s2">دخولك بإرادتك،</p>
        <p className="s3">خروجك مش بإيدك</p>
      </div>
      <span className="splash-bar" aria-hidden="true" />
      {skippable && <small className="splash-skip">المس الشاشة للدخول</small>}
    </div>
  );
}
