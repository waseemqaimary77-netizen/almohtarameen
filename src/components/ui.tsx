import { useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** ينفّذ العملية مرة واحدة حتى مع النقر المكرر، ويعرض الخطأ بلغة مفهومة. */
export function useAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => unknown) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : 'حدث خطأ غير متوقع.'); }
    finally { lock.current = false; setBusy(false); }
  };
  return { busy, error, run };
}
export const ErrorText = ({ children }: { children: ReactNode }) => children ? <p className="error" role="alert">{children}</p> : null;

/** زر مغادرة لا ينفّذ قبل تأكيد اللاعب. */
export function LeaveButton({ label, question, note, onLeave }: { label: string; question: string; note: string; onLeave: () => void }) {
  const [ask, setAsk] = useState(false);
  return (
    <>
      <button className="link" onClick={() => setAsk(true)}>{label}</button>
      {ask && createPortal(
        <div className="veil" onClick={() => setAsk(false)}>
          <div className="confirm" role="alertdialog" aria-label={question} onClick={e => e.stopPropagation()}>
            <strong>{question}</strong><p className="muted">{note}</p>
            <button className="btn gold wide" autoFocus onClick={() => setAsk(false)}>لا، خليني</button>
            <button className="btn danger wide" onClick={() => { setAsk(false); onLeave(); }}>أيوه، اطلع</button>
          </div>
        </div>, document.body)}
    </>
  );
}
