import { useEffect, useState } from 'react';
import { getSession, logout, useDb } from './backend/api';
import { Avatar, Logo } from './components/art';
import { Admin } from './screens/Admin';
import { Auth, MustChange, Pending, Select, Welcome } from './screens/Entry';
import { MatchScreen } from './screens/Match';
import { Home, Profile } from './screens/Home';
import { Lobby } from './screens/Room';

export default function App() {
  const db = useDb();
  const [entered, setEntered] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [view, setView] = useState<'home' | 'profile' | 'admin'>('home');
  const [online, setOnline] = useState(navigator.onLine);

  const session = getSession();
  const account = db.accounts.find(a => a.memberId === session?.memberId && a.sessionId === session?.sessionId && a.status !== 'banned');
  const me = db.members.find(m => m.id === account?.memberId);

  useEffect(() => {
    const f = () => setOnline(navigator.onLine);
    window.addEventListener('online', f); window.addEventListener('offline', f);
    return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); };
  }, []);
  useEffect(() => { window.scrollTo(0, 0); if (me) setPicked(null); else setView('home'); }, [entered, picked, view, me?.id]);

  if (!db.loaded) return <main className="page narrow center"><Logo size={96} /><p role="status">{db.error || 'جار التحميل…'}</p></main>;
  let screen;
  if (!account || !me) {
    screen = !entered ? <Welcome onEnter={() => setEntered(true)} />
      : picked ? <Auth memberId={picked} onBack={() => setPicked(null)} />
      : <Select onPick={setPicked} />;
  } else if (account.status === 'pending') screen = <Pending member={me} />;
  else if (account.mustChange) screen = <MustChange member={me} />;
  else {
    const room = db.rooms.find(r => r.playerIds.includes(me.id));
    screen = <>
      <header className="topbar">
        <button className="brand" onClick={() => setView('home')}><Logo size={34} /><span>المحترمين</span></button>
        <button className="me" onClick={() => setView('profile')} aria-label="الملف الشخصي">
          <Avatar member={me} size={36} /><span><strong>{me.name}</strong>{me.title && <small>{me.title}</small>}</span>
        </button>
        <nav>
          {account.admin && <button onClick={() => setView('admin')}>الإدارة</button>}
          <button onClick={() => { setPicked(null); logout(); }}>خروج</button>
        </nav>
      </header>
      {view === 'admin' && account.admin ? <Admin />
        : view === 'profile' ? <Profile me={me} onBack={() => setView('home')} />
        : room?.match ? <MatchScreen room={room} me={me} />
        : room ? <Lobby room={room} me={me} /> : <Home me={me} />}
    </>;
  }
  return <>{db.error && <p className="offline" role="alert">{db.error}</p>}{session && !account && <p className="offline" role="status">انتهت جلستك: دخل الحساب من مكان آخر أو أوقفه المشرف.</p>}{!online && <p className="offline" role="status">انقطع الإنترنت. سنعيد الاتصال تلقائياً.</p>}{screen}</>;
}
