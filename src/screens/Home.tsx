import { useState } from 'react';
import { Avatar, GameIcon } from '../components/art';
import { ErrorText, useAction } from '../components/ui';
import { changePassword, createRoom, joinRoom, useDb } from '../backend/api';
import { games } from '../data/games';
import type { Member } from '../data/members';
import { PasswordForm } from './Entry';

export function Home({ me }: { me: Member }) {
  const db = useDb();
  const [picking, setPicking] = useState(false);
  const [max, setMax] = useState(db.members.length);
  const [code, setCode] = useState('');
  const { busy, error, run } = useAction();
  return (
    <main className="page">
      <div className="home-grid">
        <section className="panel">
          <h2>غرفة جديدة</h2>
          {!picking ? <button className="btn gold wide big" onClick={() => setPicking(true)}>إنشاء غرفة</button> : <>
            <label>الحد الأقصى للاعبين: {max}
              <input type="range" min={5} max={db.members.length} value={max} onChange={e => setMax(+e.target.value)} />
            </label>
            <ul className="games">
              {games.map(g => (
                <li key={g.id}>
                  <button className="game" disabled={!g.available || busy} onClick={() => run(() => createRoom(me.id, max))}>
                    <GameIcon name={g.icon} />
                    <span><strong>{g.name}</strong><small>{g.available ? 'متاحة للعب' : 'قريباً'}</small></span>
                  </button>
                </li>
              ))}
            </ul>
          </>}
        </section>
        <section className="panel">
          <h2>انضم إلى غرفة</h2>
          <form className="stack" onSubmit={e => { e.preventDefault(); void run(() => joinRoom(me.id, code)); }}>
            <label>رمز الغرفة<input className="code-input" dir="ltr" maxLength={5} required value={code} onChange={e => setCode(e.target.value.toUpperCase())} /></label>
            <button className="btn wide" disabled={busy}>انضمام</button>
          </form>
          <ErrorText>{error}</ErrorText>
        </section>
      </div>
    </main>
  );
}

export function Profile({ me, onBack }: { me: Member; onBack: () => void }) {
  const [done, setDone] = useState(false);
  return (
    <main className="page narrow"><section className="panel center">
      <Avatar member={me} size={96} /><h2>{me.name}</h2>
      {me.title && <p className="title">{me.title}</p>}
      {me.bio && <p className="muted">{me.bio}</p>}
      <h3>تغيير كلمة المرور</h3>
      {done ? <p>تم تغيير كلمة المرور.</p> : <PasswordForm confirm label="حفظ" submit={async p => { await changePassword(me.id, p); setDone(true); }} />}
      <button className="link" onClick={onBack}>رجوع</button>
    </section></main>
  );
}
