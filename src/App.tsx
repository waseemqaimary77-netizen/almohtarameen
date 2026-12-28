import { useEffect, useState } from 'react';
import { getSession, logout, useDb } from './backend/api';
import { Avatar, Icon, Logo, type IconName } from './components/art';
import { Splash } from './screens/Splash';
import { Demo } from './screens/Demo';
import { Admin } from './screens/Admin';
import { Auth, MustChange, Pending, Select, Welcome } from './screens/Entry';
import { MatchScreen } from './screens/Match';
import { SpyScreen } from './screens/Spy';
import { StandScreen } from './screens/Stand';
import { Home, Profile } from './screens/Home';
import { Lobby } from './screens/Room';

const SEEN = 'wad-intro';
const INSIDE = 'wad-in-room';
const seen = () => { try { return !!(sessionStorage.getItem(SEEN) || localStorage.getItem(INSIDE)); } catch { return false; } };

export default function App() {
  const [intro, setIntro] = useState(() => !seen());
  return (
    <>
      {intro && <Splash onDone={() => { try { sessionStorage.setItem(SEEN, '1'); } catch { /* بلا تخزين */ } setIntro(false); }} />}
      <div style={intro ? { display: 'none' } : undefined}><Shell /></div>
    </>
  );
}

function Shell() {
  const db = useDb();
  const [entered, setEntered] = useState(false);
  const [demo, setDemo] = useState(false);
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
  const inside = !!me && db.rooms.some(r => r.playerIds.includes(me.id));
  useEffect(() => {
    if (!db.loaded) return;
    try { if (inside) localStorage.setItem(INSIDE, '1'); else localStorage.removeItem(INSIDE); } catch { /* بلا تخزين */ }
  }, [db.loaded, inside]);
  useEffect(() => { window.scrollTo(0, 0); if (me) setPicked(null); else setView('home'); }, [entered, picked, view, me?.id]);

  if (!db.loaded) return <main className="page narrow center"><Logo size={96} /><p role="status">{db.error || 'جار التحميل…'}</p></main>;
  let screen;
  if (demo) screen = <Demo me={me ?? db.members.find(m => m.id === 'waseem') ?? db.members[0]} onExit={() => setDemo(false)} />;
  else if (!account || !me) {
    screen = !entered ? <Welcome onEnter={() => setEntered(true)} onDemo={() => setDemo(true)} />
      : picked ? <Auth memberId={picked} onBack={() => setPicked(null)} />
      : <Select onPick={setPicked} />;
  } else if (account.status === 'pending') screen = <Pending member={me} />;
  else if (account.mustChange) screen = <MustChange member={me} />;
  else {
    const room = db.rooms.find(r => r.playerIds.includes(me.id));
    const playing = !!(room?.match || room?.spy || room?.stand);
    screen = <>
      {!(view === 'home' && playing) && <header className="topbar">
        <button className="brand" onClick={() => setView('home')}><Logo size={36} /><span>الواد</span></button>
        <button className="me" onClick={() => setView('profile')} aria-label="الملف الشخصي"><Avatar member={me} size={38} /></button>
      </header>}
      <div key={view + (room?.code ?? '')} className={playing && view === 'home' ? '' : 'with-tabs'}>
        {view === 'admin' && account.admin ? <Admin />
          : view === 'profile' ? <Profile me={me} onLogout={() => { setPicked(null); logout(); }} />
          : room?.match ? <MatchScreen room={room} me={me} />
          : room?.spy ? <SpyScreen room={room} me={me} />
          : room?.stand ? <StandScreen room={room} me={me} />
          : room ? <Lobby room={room} me={me} /> : <Home me={me} onDemo={() => setDemo(true)} />}
      </div>
      {!(view === 'home' && playing) && <nav className="tabbar">
        {([['home', 'home', room ? 'الغرفة' : 'الرئيسية'], ['profile', 'user', 'حسابي'], ...(account.admin ? [['admin', 'admin', 'الإدارة']] : [])] as [typeof view, IconName, string][]).map(([v, icon, label]) =>
          <button key={v} aria-current={view === v ? 'page' : undefined} onClick={() => setView(v)}><Icon name={icon} />{label}</button>)}
      </nav>}
    </>;
  }
  return <>{db.error && <p className="offline" role="alert">{db.error}</p>}{session && !account && <p className="offline" role="status">انتهت جلستك: دخل الحساب من مكان آخر أو أوقفه المشرف.</p>}{!online && <p className="offline" role="status">انقطع الإنترنت. سنعيد الاتصال تلقائياً.</p>}{screen}</>;
}
