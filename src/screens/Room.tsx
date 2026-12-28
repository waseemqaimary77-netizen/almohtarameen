import { useState } from 'react';
import { ErrorText, useAction } from '../components/ui';
import { Avatar, Icon, roleIcon } from '../components/art';
import { leaveRoom, startMatch, updateRoom, useDb } from '../backend/api';
import type { Room } from '../backend/types';
import type { Member } from '../data/members';
import { checkBalance, optionalRoles } from '../game/balance';

export function Lobby({ room, me }: { room: Room; me: Member }) {
  const db = useDb();
  const [note, setNote] = useState('');
  const { busy, error, run } = useAction();
  const host = room.hostId === me.id;
  const s = room.settings;
  const count = room.playerIds.length;
  const { errors, warnings } = checkBalance(count, s);
  const link = `${location.origin}/?room=${room.code}`;
  const copy = (t: string, ok: string) => navigator.clipboard.writeText(t).then(() => setNote(ok), () => setNote('انسخ الرمز يدوياً'));
  const invite = () => navigator.share
    ? navigator.share({ title: 'الواد', text: `تعال على الواد، مافيا المحترمين. رمز الغرفة ${room.code}`, url: link }).catch(() => {})
    : copy(link, 'تم نسخ رابط الدعوة');
  const toggle = (key: keyof typeof s, label: string, desc: string, icon: Parameters<typeof Icon>[0]['name']) => (
    <label key={key} className={s[key] ? 'toggle on' : 'toggle'}>
      <span className="badge"><Icon name={icon} /></span>
      <span className="grow"><strong>{label}</strong><small>{desc}</small></span>
      <input type="checkbox" role="switch" disabled={!host} checked={s[key]} onChange={e => updateRoom(room.code, me.id, { ...s, [key]: e.target.checked })} />
    </label>
  );
  return (
    <main className="page">
      <section className="ticket">
        <small>رمز الغرفة</small>
        <output dir="ltr">{room.code}</output>
        <div className="chips">
          <button onClick={() => copy(room.code, 'تم نسخ الرمز')}>نسخ الرمز</button>
          <button className="ok" onClick={invite}><Icon name="share" size={18} /> ادعُ الشباب</button>
        </div>
        {note && <small role="status">{note}</small>}
      </section>

      <div className="home-grid">
        <section>
          <h3 className="section">اللاعبون {count} من {room.max}</h3>
          <ul className="seats">
            {room.playerIds.map(id => {
              const m = db.members.find(x => x.id === id); if (!m) return null;
              const online = Date.now() - (db.accounts.find(a => a.memberId === id)?.lastSeen ?? 0) < 20000;
              return (
                <li key={id}>
                  <span className={online ? 'ring on' : 'ring'}><Avatar member={m} size={56} /></span>
                  <strong>{m.name}</strong>
                  <small>{id === room.hostId ? 'المضيف' : online ? 'متصل' : 'غير متصل'}</small>
                </li>
              );
            })}
            {Array.from({ length: Math.max(0, 5 - count) }, (_, i) => <li key={i} className="empty"><span className="ring" /><small>بانتظار لاعب</small></li>)}
          </ul>
        </section>
        <section>
          <h3 className="section">الشخصيات</h3>
          <p className="muted">أساسية دائماً: شيخ المافيا (صاحب الواد)، والدكتور (عمر سلهب).</p>
          {optionalRoles.map(r => toggle(r.key, r.name, r.desc, roleIcon[r.key]))}
          {toggle('doctorSelfHeal', 'الدكتور يحمي نفسه', 'يسمح للدكتور باختيار نفسه.', 'doctor')}
          {toggle('announcer', 'مذيع الواد', 'تعليقات نصية ساخرة أثناء المباراة.', 'moon')}
          {errors.map(t => <p key={t} className="error">{t}</p>)}
          {warnings.map(t => <p key={t} className="warn">{t}</p>)}
        </section>
      </div>

      <div className="actions">
        {host && <button className="btn gold wide big" disabled={busy || errors.length > 0} onClick={() => run(() => startMatch(room.code, me.id))}>بدء اللعبة</button>}
        {!host && <p className="waiting">ننتظر المضيف ليبدأ اللعبة</p>}
        <ErrorText>{error}</ErrorText>
        <button className="link" onClick={() => leaveRoom(me.id)}>مغادرة الغرفة</button>
      </div>
    </main>
  );
}
