import { useRef, useState, type ReactNode } from 'react';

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
