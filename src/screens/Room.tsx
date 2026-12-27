import { useState } from 'react';
import { ErrorText, useAction } from '../components/ui';
import { Avatar } from '../components/art';
import { leaveRoom, startMatch, updateRoom, useDb } from '../backend/api';
import type { Room } from '../backend/types';
import type { Member } from '../data/members';
import { checkBalance, optionalRoles } from '../game/balance';

export function Lobby({ room, me }: { room: Room; me: Member }) {
  const db = useDb();
  const [copied, setCopied] = useState('');
  const { busy, error, run } = useAction();
  const host = room.hostId === me.id;
  const s = room.settings;
  const { errors, warnings } = checkBalance(room.playerIds.length, s);
  const copy = () => navigator.clipboard.writeText(room.code).then(() => setCopied('تم النسخ'), () => setCopied('انسخ الرمز يدوياً'));
  return (
    <main className="page">
      <section className="keystone">
        <p>رمز الغرفة</p>
        <output dir="ltr">{room.code}</output>
        <button className="btn" onClick={copy}>{copied || 'نسخ الرمز'}</button>
      </section>
      <div className="home-grid">
        <section className="panel">
          <h2>اللاعبون {room.playerIds.length} من {room.max}</h2>
          <ul className="rows">
            {room.playerIds.map(id => {
              const m = db.members.find(x => x.id === id); if (!m) return null;
              const online = Date.now() - (db.accounts.find(a => a.memberId === id)?.lastSeen ?? 0) < 15000;
              return (
                <li key={id}>
                  <Avatar member={m} size={42} />
                  <span className="grow"><strong>{m.name}</strong>{id === room.hostId && <small>المضيف</small>}</span>
                  <span className={online ? 'status on' : 'status'}>{online ? 'متصل' : 'غير متصل'}</span>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="panel">
          <h2>الشخصيات</h2>
          <p className="muted">أساسية دائماً: شيخ المافيا (صاحب الواد)، والدكتور (عمر سلهب).</p>
          {optionalRoles.map(r => (
            <label key={r.key} className="toggle">
              <input type="checkbox" disabled={!host} checked={s[r.key]} onChange={e => updateRoom(room.code, me.id, { ...s, [r.key]: e.target.checked })} />
              <span><strong>{r.name}</strong><small>{r.desc}</small></span>
            </label>
          ))}
          <label className="toggle">
            <input type="checkbox" disabled={!host} checked={s.doctorSelfHeal} onChange={e => updateRoom(room.code, me.id, { ...s, doctorSelfHeal: e.target.checked })} />
            <span><strong>الدكتور يحمي نفسه</strong></span>
          </label>
          <label className="toggle">
            <input type="checkbox" disabled={!host} checked={s.announcer ?? true} onChange={e => updateRoom(room.code, me.id, { ...s, announcer: e.target.checked })} />
            <span><strong>تعليقات مذيع الواد</strong><small>تعليقات نصية ساخرة أثناء المباراة.</small></span>
          </label>
          {errors.map(t => <p key={t} className="error">{t}</p>)}
          {warnings.map(t => <p key={t} className="warn">{t}</p>)}
        </section>
      </div>
      <div className="actions">
        {host && <button className="btn gold wide big" disabled={busy || errors.length > 0} onClick={() => run(() => startMatch(room.code, me.id))}>بدء اللعبة</button>}
        {!host && <p className="muted">ننتظر المضيف ليبدأ اللعبة.</p>}
        <ErrorText>{error}</ErrorText>
        <button className="btn danger" onClick={() => leaveRoom(me.id)}>مغادرة الغرفة</button>
      </div>
    </main>
  );
}
