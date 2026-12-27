import { useState } from 'react';
import { Avatar } from '../components/art';
import { ErrorText, useAction } from '../components/ui';
import * as api from '../backend/api';
import type { Member } from '../data/members';
import { categories, type Announcement, type Category } from '../data/announcements';

const statusName = { pending: 'بانتظار الموافقة', active: 'مفعّل', banned: 'محظور' };

function MemberEditor({ member, run, done }: { member: Member; run: (f: () => unknown) => Promise<void>; done: () => void }) {
  const [m, setM] = useState(member);
  const field = (k: 'name' | 'title' | 'bio', label: string) => <label>{label}<input value={m[k]} onChange={e => setM({ ...m, [k]: e.target.value })} /></label>;
  return (
    <form className="stack panel" onSubmit={e => { e.preventDefault(); void run(async () => { await api.saveMember(m); done(); }); }}>
      {field('name', 'الاسم')}{field('title', 'اللقب (اختياري)')}{field('bio', 'الوصف (اختياري)')}
      <div className="chips"><button className="btn gold">حفظ</button><button type="button" className="btn" onClick={done}>إلغاء</button></div>
    </form>
  );
}

export function Admin() {
  const db = api.useDb();
  const [tab, setTab] = useState<'members' | 'rooms' | 'wad' | 'log'>('members');
  const [edit, setEdit] = useState<Member | null>(null);
  const [line, setLine] = useState<Announcement>({ id: '', cat: 'talk', text: '' });
  const [temp, setTemp] = useState('');
  const { busy, error, run } = useAction();
  const free = db.members.filter(m => !db.accounts.some(a => a.memberId === m.id));
  const [ask, setAsk] = useState<{ q: string; f: () => unknown } | null>(null);
  const sure = (q: string, f: () => unknown) => setAsk({ q, f });
  return (
    <main className="page">
      <h2>لوحة الإدارة</h2>
      <nav className="tabs">
        {([['members', 'الأعضاء'], ['rooms', 'الغرف'], ['wad', 'المذيع'], ['log', 'السجل']] as const).map(([k, t]) =>
          <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t}</button>)}
      </nav>
      <ErrorText>{error}</ErrorText>
      {ask && <div className="confirm" role="alertdialog" aria-label={ask.q}>
        <p>{ask.q}</p>
        <div className="chips"><button className="ok" disabled={busy} onClick={() => { setAsk(null); void run(ask.f); }}>تأكيد</button><button onClick={() => setAsk(null)}>إلغاء</button></div>
      </div>}
      {temp && <p className="warn">{temp}</p>}

      {tab === 'members' && <>
        {edit ? <MemberEditor key={edit.id} member={edit} run={run} done={() => setEdit(null)} />
          : <button className="btn" onClick={() => setEdit({ id: '', name: '', title: '', bio: '' })}>إضافة عضو</button>}
        <ul className="rows">
          {db.members.map(m => {
            const a = db.accounts.find(x => x.memberId === m.id);
            return (
              <li key={m.id} className="admin-row">
                <Avatar member={m} size={42} />
                <span className="grow"><strong>{m.name}</strong><small>{a ? statusName[a.status] : 'بدون حساب'}{a?.admin ? '، المشرف' : ''}</small></span>
                <div className="chips">
                  <button onClick={() => setEdit(m)}>تعديل</button>
                  {a && !a.admin && <>
                    {a.status === 'pending' && <button className="ok" disabled={busy} onClick={() => run(() => api.approve(m.id))}>موافقة</button>}
                    {a.status === 'banned' ? <button onClick={() => run(() => api.unban(m.id))}>فك الحظر</button> : <button onClick={() => sure(`حظر ${m.name}؟`, () => api.ban(m.id))}>حظر</button>}
                    <button onClick={() => sure(`سحب الشخصية من حساب ${m.name}؟`, () => api.revoke(m.id))}>سحب الشخصية</button>
                    <button disabled={busy} onClick={() => sure(`إعادة تعيين كلمة مرور ${m.name}؟`, async () => setTemp(`كلمة المرور المؤقتة لـ ${m.name}: ${await api.resetPassword(m.id)}`))}>كلمة مرور مؤقتة</button>
                    <select value="" aria-label={`نقل حساب ${m.name}`} onChange={e => { const to = e.target.value; sure('تأكيد نقل الحساب؟', () => api.transfer(m.id, to)); }}>
                      <option value="" disabled>نقل إلى…</option>
                      {free.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                  </>}
                  {!a?.admin && <button className="bad" onClick={() => sure(`إزالة ${m.name} نهائياً؟`, () => api.removeMember(m.id))}>إزالة</button>}
                </div>
              </li>
            );
          })}
        </ul>
      </>}

      {tab === 'rooms' && (db.rooms.length ? <ul className="rows">{db.rooms.map(r =>
        <li key={r.code}><span className="grow"><strong dir="ltr">{r.code}</strong><small>{r.playerIds.length} من {r.max} لاعبين</small></span>
          <div className="chips"><button className="bad" onClick={() => sure('إنهاء الغرفة؟', () => api.endRoom(r.code))}>إنهاء</button></div></li>)}</ul>
        : <p className="muted">لا توجد غرف نشطة الآن.</p>)}

      {tab === 'wad' && <>
        <form className="stack panel" onSubmit={e => { e.preventDefault(); void run(async () => { await api.saveAnnouncement(line); setLine({ ...line, id: '', text: '' }); }); }}>
          <label>المرحلة<select value={line.cat} onChange={e => setLine({ ...line, cat: e.target.value as Category })}>
            {Object.entries(categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>نص التعليق<textarea rows={3} value={line.text} onChange={e => setLine({ ...line, text: e.target.value })} /></label>
          <div className="chips"><button className="btn gold">{line.id ? 'حفظ التعديل' : 'إضافة'}</button>
            {line.id && <button type="button" className="btn" onClick={() => setLine({ id: '', cat: line.cat, text: '' })}>إلغاء</button>}</div>
        </form>
        <ul className="rows">{db.announcements.map(a => <li key={a.id}><span className="grow">{a.text}<small>{categories[a.cat]}</small></span>
          <div className="chips"><button onClick={() => { setLine(a); window.scrollTo(0, 0); }}>تعديل</button><button className="bad" onClick={() => sure('حذف التعليق؟', () => api.removeAnnouncement(a.id))}>حذف</button></div></li>)}</ul>
      </>}

      {tab === 'log' && (db.log.length ? <ul className="rows">{db.log.map((l, i) =>
        <li key={i}><span className="grow">{l.text}<small>{new Date(l.at).toLocaleString('ar')}</small></span></li>)}</ul>
        : <p className="muted">لم تُنفَّذ أي عملية إدارية بعد.</p>)}
    </main>
  );
}
