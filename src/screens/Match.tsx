/** شاشة المباراة: كل لاعب يرى من جهازه ما يخص دوره فقط. */
import { useEffect, useState, type ReactNode } from 'react';
import { Avatar } from '../components/art';
import { act, leaveRoom, startMatch, toLobby, useDb } from '../backend/api';
import type { Room } from '../backend/types';
import type { Member } from '../data/members';
import { isMafia, killer, type Player, type Role, type Winner } from '../game/engine';
import type { Action } from '../game/match';
import { playSound } from '../sound';

const roles: Record<Role, [string, string, string]> = {
  sheikh: ['شيخ المافيا – صاحب الواد', 'أنت قائد المافيا.', 'ترى أعضاء المافيا، وتختار ضحية كل ليلة.'],
  doctor: ['الدكتور – عمر سلهب', 'أنت مع المواطنين.', 'تحمي لاعباً كل ليلة، ولا تحمي الشخص نفسه ليلتين متتاليتين.'],
  silencer: ['مافيا التسكيت – أحمد عفيفي', 'أنت من المافيا.', 'تُسكت لاعباً كل ليلة. إذا خرج الشيخ والجاسوس تقتل أيضاً.'],
  spy: ['الجاسوس – وسيم قيمري', 'أنت مساعد شيخ المافيا.', 'تقترح الضحية، وتتولى القرار إذا خرج الشيخ.'],
  joker: ['الجوكر – أنس أبو رميلة', 'أنت وحدك.', 'اجعلهم يشكّون بك. إذا أخرجوك بالتصويت فزت.'],
  detective: ['المحقق – المحنك', 'أنت مع المواطنين.', 'تفحص لاعباً كل ليلة: مافيا أو ليس مافيا.'],
  sniper: ['قناص المحترمين – إبراهيم رويدي', 'أنت مع المواطنين.', 'طلقة واحدة. إن أصبت غير المافيا خرجت أنت.'],
  citizen: ['مواطن', 'أنت مع المواطنين.', 'ناقش، وصوّت، واكشف المافيا.'],
};
const winText: Record<Winner, string> = { citizens: 'فاز المواطنون', mafia: 'فازت المافيا', joker: 'فاز الجوكر وحده' };

export function MatchScreen({ room, me }: { room: Room; me: Member }) {
  const db = useDb();
  const m = room.match!;
  const [now, setNow] = useState(Date.now());
  const [chosen, setChosen] = useState('');
  const [open, setOpen] = useState(false);
  const host = room.hostId === me.id;
  const my = m.players.find(p => p.id === me.id);
  const alive = m.players.filter(p => p.alive);
  const member = (id: string): Member => db.members.find(x => x.id === id) ?? { id, name: 'عضو سابق', title: '', bio: '' };
  const name = (id: string) => member(id).name;
  const text = (t: string) => t.replace(/\{([^}]+)\}/g, (_, id: string) => name(id));
  const send = (a: Action) => act(room.code, me.id, a);

  useEffect(() => { const t = setInterval(() => { setNow(Date.now()); }, 500); return () => clearInterval(t); }, []);
  useEffect(() => { setChosen(''); window.scrollTo(0, 0); }, [m.step, m.round, m.turn]);
  useEffect(() => { if (m.step === 'cards') { setOpen(false); playSound('gameStart'); } }, [m.step]);

  const button = (label: string, f: () => void, disabled = false) => <button className="btn gold wide" disabled={disabled} onClick={f}>{label}</button>;
  const pick = (list: Player[], label: string, f: (id: string) => void) => (
    <>
      <div className="picks">{list.map(p => (
        <button key={p.id} className="pick" aria-pressed={chosen === p.id} onClick={() => setChosen(p.id)}>
          <Avatar member={member(p.id)} size={40} /><span>{name(p.id)}</span>
        </button>))}
      </div>
      {button(label, () => { f(chosen); setChosen(''); }, !list.some(p => p.id === chosen))}
    </>
  );
  const hostNext = (label: string) => host ? button(label, () => send({ type: 'next' })) : <p className="muted">ننتظر المضيف.</p>;

  let title = '', body: ReactNode = null, night = false;
  const sleeping = <p className="muted">عيناك مغمضتان. انتظر.</p>;
  const mine = (r: Role) => my?.alive && my.role === r;

  if (m.step === 'cards') {
    const [rn, rd, rp] = roles[my?.role ?? 'citizen'];
    title = 'بطاقتك السرية';
    body = <>
      <p className="muted">تبدأ الجولة خلال {Math.max(0, Math.ceil((m.deadline - now) / 1000))} ثانية</p>
      <ul className="rows">{m.players.map(p => <li key={p.id}><Avatar member={member(p.id)} size={38} /><span className="grow">{name(p.id)}</span><span className={m.ready.includes(p.id) ? 'status on' : 'status'}>{m.ready.includes(p.id) ? 'مستعد' : 'يقرأ'}</span></li>)}</ul>
      {!open ? button('افتح بطاقتك', () => setOpen(true)) : <section className="idcard">
        <h2>{rn}</h2><p>{rd}</p><p className="muted">{rp}</p>
        {button(m.ready.includes(me.id) ? 'أنت مستعد' : 'فهمت، أنا مستعد', () => send({ type: 'ready' }), m.ready.includes(me.id))}
      </section>}
    </>;
  } else if (m.step === 'mafia') {
    night = true; title = 'المافيا، افتحوا أعينكم';
    if (my?.alive && isMafia(my.role)) {
      const targets = alive.filter(p => !isMafia(p.role));
      const decides = killer(m.players)?.id === me.id;
      body = <>
        <p>فريقك: {m.players.filter(p => isMafia(p.role)).map(p => `${name(p.id)} (${roles[p.role][0].split(' – ')[0]}${p.alive ? '' : '، خرج'})`).join('، ')}</p>
        {m.night.suggestion && <p className="warn">اقتراح الجاسوس: {name(m.night.suggestion)}</p>}
        {decides && (m.night.victim ? <p>الضحية: {name(m.night.victim)}</p> : <><p>اختر الضحية</p>{pick(targets, 'تأكيد القتل', t => send({ type: 'victim', target: t }))}</>)}
        {!decides && my.role === 'spy' && <><p>اقترح ضحية على الشيخ</p>{pick(targets, 'إرسال الاقتراح', t => send({ type: 'suggest', target: t }))}</>}
        {my.role === 'silencer' && (m.night.silence ? <p>ستُسكت {name(m.night.silence)}.</p>
          : (!decides || m.night.victim) && <><p>من تُسكت؟</p>{pick(alive, 'تأكيد التسكيت', t => send({ type: 'silence', target: t }))}</>)}
      </>;
    } else body = sleeping;
  } else if (m.step === 'doctor') {
    night = true; title = 'أغمضوا أعينكم… افتح عينيك يا عمر سلهب';
    body = mine('doctor') ? <><p>من تحمي الليلة؟</p>{m.lastSave && <p className="muted">لا يمكنك حماية {name(m.lastSave)} مرتين متتاليتين.</p>}
      {pick(alive.filter(p => p.id !== m.lastSave && (room.settings.doctorSelfHeal || p.id !== me.id)), 'تأكيد الحماية', t => send({ type: 'save', target: t }))}</> : sleeping;
  } else if (m.step === 'detective') {
    night = true; title = 'المحقق، افتح عينيك';
    body = !mine('detective') ? sleeping : m.night.checked
      ? <><p className="verdict">{name(m.night.checked)}: {m.night.checkedMafia ? 'مافيا' : 'ليس مافيا'}</p>{button('متابعة', () => send({ type: 'next' }))}</>
      : <><p>من تفحص؟</p>{pick(alive.filter(p => p.id !== me.id), 'افحص', t => send({ type: 'check', target: t }))}</>;
  } else if (m.step === 'sniper') {
    night = true; title = 'القناص، افتح عينيك';
    body = mine('sniper') && !m.shotUsed ? <>{pick(alive.filter(p => p.id !== me.id), 'أطلق الطلقة', t => send({ type: 'shot', target: t }))}
      <button className="btn wide" onClick={() => send({ type: 'hold' })}>الاحتفاظ بالطلقة</button></> : sleeping;
  } else if (m.step === 'result') {
    night = true; title = 'لنكتشف من الذي أخذه صاحب الواد إلى الواد…';
    body = <>{m.report.map(t => <p key={t} className="verdict">{text(t)}</p>)}{hostNext('متابعة')}</>;
  } else if (m.step === 'talk') {
    const id = m.order[m.turn];
    title = id === me.id ? 'دورك في الكلام' : 'دور الكلام';
    body = <>
      {m.night.silence === me.id && my?.alive && <p className="error">أنت مسكوت، لا تستطيع الكلام هذه الجولة.</p>}
      <Avatar member={member(id)} size={110} /><h2>{name(id)}</h2>{member(id).title && <p className="title">{member(id).title}</p>}
      {id === me.id ? button('جاهز', () => send({ type: 'next' })) : <><p className="muted">يتكلم على Discord.</p>{host && <button className="link" onClick={() => send({ type: 'next' })}>تخطي دوره</button>}</>}
      <small>{m.turn + 1} من {m.order.length}</small>
    </>;
  } else if (m.step === 'vote') {
    title = 'التصويت';
    body = <>
      {!my?.alive ? <p className="muted">خرجت من اللعبة، لا تصوّت.</p> : me.id in m.votes ? <p>وصل صوتك.</p>
        : <>{pick(alive.filter(p => p.id !== me.id), 'أرسل صوتي', t => send({ type: 'vote', target: t }))}<button className="btn wide" onClick={() => send({ type: 'vote', target: null })}>تخطي التصويت</button></>}
      <small>صوّت {Object.keys(m.votes).length} من {alive.length}</small>
      {host && <button className="link" onClick={() => send({ type: 'next' })}>إنهاء التصويت الآن</button>}
    </>;
  } else if (m.step === 'votes') {
    title = 'نتيجة التصويت';
    body = <><ul className="rows">{m.tally.map(([id, n]) => <li key={id ?? 'skip'}><span className="grow">{id ? name(id) : 'تخطي'}</span><strong>{n}</strong></li>)}</ul>
      <p className="verdict">{text(m.verdict)}</p>{hostNext('متابعة')}</>;
  } else {
    title = winText[m.result!];
    body = <>
      <ul className="rows">{m.players.map(p => <li key={p.id}><Avatar member={member(p.id)} size={38} /><span className="grow"><strong>{name(p.id)}</strong><small>{roles[p.role][0]}</small></span><span className={p.alive ? 'status on' : 'status'}>{p.alive ? 'نجا' : 'خرج'}</span></li>)}</ul>
      <p>الجولات: {m.round}. ضحايا المافيا: {m.stats.victims}. أصوات على المافيا: {m.stats.right}. إنقاذات الدكتور: {m.stats.saves}.</p>
      {host ? <>{button('العب مرة أخرى', () => startMatch(room.code, me.id))}<button className="btn wide" onClick={() => toLobby(room.code, me.id)}>تغيير الشخصيات</button></> : <p className="muted">ننتظر المضيف.</p>}
    </>;
  }

  const bubble = (room.settings.announcer ?? true) && m.say && now - m.say.at < 7000 ? m.say : null;
  return (
    <main className={night ? 'match night' : 'match'}>
      <div className="wad" aria-live="polite">{bubble && <p key={bubble.at}><b>مذيع الواد</b>{bubble.text}</p>}</div>
      <h2>{title}</h2>
      {my && !my.alive && m.step !== 'end' && <p className="muted">خرجت من اللعبة، وتتابع كمتفرج.</p>}
      {body}
      <button className="link" onClick={() => leaveRoom(me.id)}>مغادرة المباراة</button>
    </main>
  );
}
