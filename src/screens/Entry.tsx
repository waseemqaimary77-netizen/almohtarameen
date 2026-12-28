import { useState } from 'react';
import { Avatar, Logo } from '../components/art';
import emblem from '../assets/emblem.jpg';
import { ErrorText, useAction } from '../components/ui';
import { changePassword, login, logout, register, useDb } from '../backend/api';
import type { Member } from '../data/members';

export function Welcome({ onEnter, onDemo }: { onEnter: () => void; onDemo: () => void }) {
  return (
    <main className="welcome">
      <div>
        <img className="emblem" src={emblem} alt="الواد المحترمين" />
        <p className="motto">دخولك بإرادتك،<br />خروجك مش بإيدك</p>
        <button className="btn gold wide big" onClick={onEnter}>ادخل الديوان</button>
        <button className="link" onClick={onDemo}>جرّب اللعبة بدون حساب</button>
      </div>
    </main>
  );
}

export function Select({ onPick }: { onPick: (id: string) => void }) {
  const db = useDb();
  return (
    <main className="page">
      <header className="banner"><img className="emblem" src={emblem} alt="الواد المحترمين" /><h2>مين أنت؟</h2><p className="muted">اختر اسمك من أعضاء المجموعة</p></header>
      <ul className="roster">
        {db.members.map((m, i) => {
          const a = db.accounts.find(x => x.memberId === m.id);
          return (
            <li key={m.id} style={{ animationDelay: `${i * 30}ms` }}>
              <button className={m.title ? 'person titled' : 'person'} onClick={() => onPick(m.id)}>
                <Avatar member={m} size={54} />
                <span className="grow"><strong>{m.name}</strong>{m.title && <span className="title">{m.title}</span>}{m.bio && <small>{m.bio}</small>}</span>
                {a && <em>{a.status === 'pending' ? 'بانتظار الموافقة' : 'محجوز'}</em>}
              </button>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

function PasswordForm({ submit, label, confirm, needCode }: { submit: (p: string, code: string) => unknown; label: string; confirm: boolean; needCode?: boolean }) {
  const [p, setP] = useState(''), [p2, setP2] = useState(''), [code, setCode] = useState('');
  const { busy, error, run } = useAction();
  return (
    <form className="stack" onSubmit={e => { e.preventDefault(); void run(() => {
      if (confirm && p.length < 8) throw new Error('كلمة المرور 8 خانات على الأقل.');
      if (confirm && p !== p2) throw new Error('كلمتا المرور غير متطابقتين.');
      return submit(p, code);
    }); }}>
      <label>كلمة المرور<input type="password" required value={p} onChange={e => setP(e.target.value)} autoComplete={confirm ? 'new-password' : 'current-password'} /></label>
      {confirm && <label>تأكيد كلمة المرور<input type="password" required value={p2} onChange={e => setP2(e.target.value)} autoComplete="new-password" /></label>}
      {needCode && <label>رمز المشرف<input required dir="ltr" value={code} onChange={e => setCode(e.target.value)} autoComplete="off" /></label>}
      <ErrorText>{error}</ErrorText>
      <button className="btn gold wide" disabled={busy}>{busy ? 'لحظة…' : label}</button>
    </form>
  );
}
export { PasswordForm };

export function Auth({ memberId, onBack }: { memberId: string; onBack: () => void }) {
  const db = useDb();
  const member = db.members.find(m => m.id === memberId) as Member | undefined;
  const exists = db.accounts.some(a => a.memberId === memberId);
  if (!member) return <main className="page narrow"><p>هذا العضو لم يعد موجوداً.</p><button className="btn" onClick={onBack}>رجوع</button></main>;
  return (
    <main className="page narrow">
      <section className="idcard">
        <div className="cover" style={{ backgroundImage: `url(${emblem})` }}><Avatar member={member} size={96} /></div>
        <h2 className="bigname">{member.name}</h2>
        {member.title && <p className="ribbon">{member.title}</p>}
        {member.bio && <p className="muted">{member.bio}</p>}
        <p>{exists ? 'أهلاً بعودتك. اكتب كلمة المرور.' : 'أنشئ كلمة مرور لحسابك.'}</p>
        <PasswordForm key={String(exists)} confirm={!exists} label={exists ? 'دخول' : 'إنشاء الحساب'}
          needCode={!exists && memberId === 'waseem'} submit={(p, code) => exists ? login(memberId, p) : register(memberId, p, code)} />
        <button className="link" onClick={onBack}>ليست شخصيتي</button>
      </section>
    </main>
  );
}

export function Pending({ member }: { member: Member }) {
  return (
    <main className="page narrow"><section className="panel center">
      <Avatar member={member} size={96} /><h2>طلبك وصل</h2>
      <p>حجزنا لك شخصية {member.name}. يتفعّل الحساب بعد موافقة وسيم.</p>
      <button className="btn" onClick={logout}>تسجيل الخروج</button>
    </section></main>
  );
}

export function MustChange({ member }: { member: Member }) {
  return (
    <main className="page narrow"><section className="panel center">
      <h2>اختر كلمة مرور جديدة</h2>
      <PasswordForm confirm label="حفظ" submit={p => changePassword(member.id, p)} />
    </section></main>
  );
}
