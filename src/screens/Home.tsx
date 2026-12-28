import { useEffect, useState } from 'react';
import { Avatar, GameIcon, Icon } from '../components/art';
import { ErrorText, useAction } from '../components/ui';
import { changePassword, createRoom, joinRoom, useDb } from '../backend/api';
import { games } from '../data/games';
import type { Member } from '../data/members';
import emblem from '../assets/emblem.jpg';
import { PasswordForm } from './Entry';

export function Home({ me, onDemo }: { me: Member; onDemo: () => void }) {
  const db = useDb();
  const [max, setMax] = useState(db.members.length);
  const [code, setCode] = useState('');
  const { busy, error, run } = useAction();

  useEffect(() => { // رابط الدعوة: ?room=CODE
    const invite = new URLSearchParams(location.search).get('room');
    if (!invite) return;
    history.replaceState(null, '', location.pathname);
    void run(() => joinRoom(me.id, invite));
  }, []);

  return (
    <main className="page">
      <section className="hero">
        <img className="emblem" src={emblem} alt="الواد المحترمين" />
        <p>أهلاً</p><h2>{me.name}</h2>{me.title && <span className="ribbon">{me.title}</span>}
      </section>

      <form className="joinbar" onSubmit={e => { e.preventDefault(); void run(() => joinRoom(me.id, code)); }}>
        <input className="code-input" dir="ltr" maxLength={5} required aria-label="رمز الغرفة" placeholder="رمز الغرفة" value={code} onChange={e => setCode(e.target.value.toUpperCase())} />
        <button className="btn" disabled={busy}>انضمام</button>
      </form>
      <ErrorText>{error}</ErrorText>

      <button className="game trial" onClick={onDemo}>
        <span className="badge"><Icon name="eye" size={30} /></span>
        <span className="grow"><strong>الوضع التجريبي</strong><small>العب وحدك مع لاعبين وهميين</small></span>
      </button>

      <h3 className="section">ابدأ غرفة جديدة</h3>
      <div className="stepper">
        <span>أقصى عدد لاعبين</span>
        <button aria-label="أقل" disabled={max <= 3} onClick={() => setMax(max - 1)}>−</button>
        <output>{max}</output>
        <button aria-label="أكثر" disabled={max >= db.members.length} onClick={() => setMax(max + 1)}>+</button>
      </div>
      <ul className="games">
        {games.map(g => (
          <li key={g.id}>
            <button className={g.available ? 'game live' : 'game'} disabled={!g.available || busy} onClick={() => run(() => createRoom(me.id, g.id === 'mafia' ? Math.max(5, max) : max, g.id))}>
              <span className="badge"><GameIcon name={g.icon} /></span>
              <span className="grow"><strong>{g.name}</strong><small>{g.available ? 'اضغط لإنشاء غرفة' : 'قريباً'}</small></span>
              {g.available && <em>العب</em>}
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

export function Profile({ me, onLogout }: { me: Member; onLogout: () => void }) {
  const db = useDb();
  const [done, setDone] = useState(false);
  const mine = db.stats?.[me.id] ?? { played: 0, wins: 0, survived: 0 };
  const board = Object.entries(db.stats ?? {}).sort((a, b) => b[1].wins - a[1].wins || a[1].played - b[1].played);
  return (
    <main className="page narrow">
      <section className="panel center">
        <Avatar member={me} size={104} /><h2 className="bigname">{me.name}</h2>
        {me.title && <span className="ribbon">{me.title}</span>}
        {me.bio && <p className="muted">{me.bio}</p>}
        <dl className="numbers">
          <div><dt>مباريات</dt><dd>{mine.played}</dd></div>
          <div><dt>فوز</dt><dd>{mine.wins}</dd></div>
          <div><dt>نجاة</dt><dd>{mine.survived}</dd></div>
        </dl>
      </section>

      <h3 className="section">ترتيب المحترمين</h3>
      {board.length ? <ol className="rows board">{board.map(([id, s], i) => {
        const m = db.members.find(x => x.id === id); if (!m) return null;
        return <li key={id}><b>{i + 1}</b><Avatar member={m} size={38} /><span className="grow"><strong>{m.name}</strong><small>من {s.played} مباريات</small></span><span className="score">{s.wins} فوز</span></li>;
      })}</ol> : <p className="muted">يظهر الترتيب بعد أول مباراة.</p>}

      <details className="panel"><summary>تغيير كلمة المرور</summary>
        {done ? <p>تم تغيير كلمة المرور.</p> : <PasswordForm confirm label="حفظ" submit={async p => { await changePassword(me.id, p); setDone(true); }} />}
      </details>
      <button className="btn danger wide" onClick={onLogout}>تسجيل الخروج</button>
    </main>
  );
}
