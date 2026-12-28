/** شاشة المباراة: كل لاعب يرى من جهازه ما يخص دوره فقط. */
import { useEffect, useState, type ReactNode } from 'react';
import { Avatar, Icon, roleIcon } from '../components/art';
import { LeaveButton } from '../components/ui';
import { act, leaveRoom, startMatch, toLobby, useDb } from '../backend/api';
import type { Room } from '../backend/types';
import type { Member } from '../data/members';
import { isMafia, killer, type Player, type Role, type Winner } from '../game/engine';
import type { Action } from '../game/match';
import { playSound } from '../sound';
import emblem from '../assets/emblem.jpg';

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

/** العمليات التي تحتاجها الشاشة. */
export interface MatchOps { act(a: Action): void; leave(): void; again(): void; lobby(): void; }

export function MatchScreen({ room, me, ops }: { room: Room; me: Member; ops?: MatchOps }) {
  const db = useDb();
  const o: MatchOps = ops ?? {
    act: a => { void act(room.code, me.id, a); }, leave: () => { void leaveRoom(me.id); },
    again: () => { void startMatch(room.code, me.id); }, lobby: () => { void toLobby(room.code, me.id); },
  };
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
  const send = (a: Action) => o.act(a);

  useEffect(() => { const t = setInterval(() => { setNow(Date.now()); }, 500); return () => clearInterval(t); }, []);
  useEffect(() => { setChosen(''); window.scrollTo(0, 0); }, [m.step, m.round, m.turn, m.queue?.[0]]);
  // اهتزاز عندما يأتي دورك، وإبقاء الشاشة مضاءة أثناء المباراة
  const myTurn = ((m.step === 'talk' || m.step === 'vote') && m.order[m.turn] === me.id) || (m.step === 'defense' && m.queue[0] === me.id);
  useEffect(() => { if (myTurn) navigator.vibrate?.([120, 60, 120]); }, [myTurn]);
  useEffect(() => {
    let lock: { release(): Promise<void> } | undefined;
    const take = () => (navigator as any).wakeLock?.request('screen').then((l: typeof lock) => { lock = l; }).catch(() => {});
    take(); document.addEventListener('visibilitychange', take);
    return () => { document.removeEventListener('visibilitychange', take); void lock?.release(); };
  }, []);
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

  const table = (center: ReactNode) => (
    <ul className="table" data-many={m.players.length > 9 || undefined}>
      {m.players.map((p, i) => {
        const a = (i / m.players.length) * 2 * Math.PI + Math.PI / 2;
        const ready = m.step === 'cards' && m.ready.includes(p.id);
        return (
          <li key={p.id} className={[p.alive ? '' : 'dead', ready ? 'ready' : ''].join(' ')} style={{ left: `${50 + 41 * Math.cos(a)}%`, top: `${50 + 41 * Math.sin(a)}%` }}>
            <Avatar member={member(p.id)} size={44} /><small>{p.id === me.id ? 'أنت' : name(p.id).split(' ')[0] === 'أحمد' ? name(p.id) : name(p.id).split(' ')[0]}</small>
          </li>
        );
      })}
      <li className="middle"><img src={emblem} alt="" />{center}</li>
    </ul>
  );

  const choice = (id: string | null) => id ? name(id) : 'تخطي';
  const ballotList = Object.keys(m.votes).length > 0 && (
    <ul className="rows ballots">{Object.entries(m.votes).map(([voter, to]) => (
      <li key={voter}><Avatar member={member(voter)} size={30} /><span className="grow"><strong>{name(voter)}</strong></span><span className="arrow">صوّت على</span><b>{choice(to)}</b></li>
    ))}</ul>
  );

  let title = '', body: ReactNode = null, night = false;
  const sleeping = <p className="muted">عيناك مغمضتان. انتظر.</p>;
  const mine = (r: Role) => my?.alive && my.role === r;

  if (m.step === 'cards') {
    const role = my?.role ?? 'citizen';
    const [rn, rd, rp] = roles[role];
    const left = Math.max(0, Math.ceil((m.deadline - now) / 1000));
    title = 'بطاقتك السرية';
    body = <>
      {table(<><b className="count">{left}</b><small>ثانية</small></>)}
      <div className={open ? 'flip open' : 'flip'}>
        <div>
          <button className="face back" onClick={() => setOpen(true)} disabled={open}><img src={emblem} alt="" /><span>افتح بطاقتك</span><small>لا تخلّي حدا يشوف شاشتك</small></button>
          <section className={isMafia(role) ? 'face front bad' : role === 'joker' ? 'face front odd' : 'face front'} aria-hidden={!open}>
            {open && <><Icon name={roleIcon[role]} size={56} /><h2>{rn}</h2><p>{rd}</p><p className="muted">{rp}</p>
              {button(m.ready.includes(me.id) ? 'أنت مستعد' : 'فهمت، أنا مستعد', () => send({ type: 'ready' }), m.ready.includes(me.id))}</>}
          </section>
        </div>
      </div>
    </>;
  } else if (m.step === 'mafia') {
    night = true; title = 'المافيا، افتحوا أعينكم';
    if (my?.alive && isMafia(my.role)) {
      const targets = alive.filter(p => !isMafia(p.role));
      const decides = killer(m.players)?.id === me.id;
      // الشيخ ينتظر اقتراح مساعده 25 ثانية على الأكثر
      const helper = m.players.some(p => p.role === 'spy' && p.alive && p.id !== me.id);
      const advice = Math.max(0, Math.ceil((m.deadline - now) / 1000) - 35);
      const waitAdvice = my.role === 'sheikh' && helper && !m.night.suggestion && advice > 0;
      body = <>
        <p>فريقك: {m.players.filter(p => isMafia(p.role)).map(p => `${name(p.id)} (${roles[p.role][0].split(' – ')[0]}${p.alive ? '' : '، خرج'})`).join('، ')}</p>
        {m.night.suggestion && <p className="warn">اقتراح المساعد (الجاسوس): {name(m.night.suggestion)}</p>}
        {decides && m.night.silence && <p className="warn">مافيا التسكيت اختار يسكّت: {name(m.night.silence)}</p>}
        {decides && (m.night.victim ? <p>الضحية: {name(m.night.victim)}</p>
          : waitAdvice ? <p className="muted">بانتظار اقتراح المساعد… ({advice} ثانية)</p>
          : <><p>اختر الضحية</p>{pick(targets, 'تأكيد القتل', t => send({ type: 'victim', target: t }))}</>)}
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
      <span className={id === me.id ? 'spot mine' : 'spot'}><Avatar member={member(id)} size={128} /></span><h2 className="bigname">{name(id)}</h2>{member(id).title && <p className="title">{member(id).title}</p>}
      {id === me.id ? button('جاهز', () => send({ type: 'next' })) : <><p className="muted">يتكلم على Discord.</p>{host && <button className="link" onClick={() => send({ type: 'next' })}>تخطي دوره</button>}</>}
      <small>{m.turn + 1} من {m.order.length}</small>
    </>;
  } else if (m.step === 'vote') {
    const voter = m.order[m.turn], mineNow = voter === me.id && my?.alive;
    title = mineNow ? 'دورك في التصويت' : m.revising ? 'تعديل الأصوات' : 'التصويت';
    body = <>
      {m.revising && <p className="warn">انتهى التبرير. كل واحد بدوره يثبّت صوته أو يغيّره.</p>}
      {mineNow ? <>
        {m.revising && me.id in m.votes && <button className="btn wide" onClick={() => send({ type: 'vote', target: m.votes[me.id] })}>أثبّت صوتي: {choice(m.votes[me.id])}</button>}
        {pick(alive.filter(p => p.id !== me.id), m.revising ? 'غيّر صوتي' : 'صوّت', t => send({ type: 'vote', target: t }))}
        <button className="btn wide" onClick={() => send({ type: 'vote', target: null })}>تخطي التصويت</button>
      </> : <>
        <span className="spot"><Avatar member={member(voter)} size={84} /></span>
        <p className="verdict">الدور على {name(voter)}</p>
        {host && <button className="link" onClick={() => send({ type: 'next' })}>تخطي دوره</button>}
      </>}
      <small>{Math.min(m.turn + 1, m.order.length)} من {m.order.length}</small>
      {ballotList}
    </>;
  } else if (m.step === 'defense') {
    const id = m.queue[0];
    const left = Math.max(0, Math.ceil((m.deadline - now) / 1000));
    title = id === me.id ? 'دافع عن نفسك' : 'دقيقة تبرير';
    body = <>
      <span className={id === me.id ? 'spot mine' : 'spot'}><Avatar member={member(id)} size={110} /></span>
      <h2 className="bigname">{name(id)}</h2>
      {m.muted ? <p className="error">مسكوت هذه الجولة، لا يستطيع التبرير.</p> : <p className="verdict">{left} ثانية</p>}
      {m.queue.length > 1 && <p className="muted">بعده: {m.queue.slice(1).map(name).join('، ')}</p>}
      {id === me.id ? button('خلصت تبريري', () => send({ type: 'next' })) : host && <button className="link" onClick={() => send({ type: 'next' })}>إنهاء دقيقته</button>}
      {ballotList}
    </>;
  } else if (m.step === 'votes') {
    title = 'نتيجة التصويت';
    body = <><p className="verdict">{text(m.verdict)}</p>
      <ul className="rows">{m.tally.map(([id, n]) => <li key={id ?? 'skip'}><span className="grow">{choice(id)}</span><strong>{n}</strong></li>)}</ul>
      {ballotList}{hostNext('متابعة')}</>;
  } else {
    title = winText[m.result!];
    body = <>
      <div className={`winner ${m.result}`}><Icon name={m.result === 'mafia' ? 'mafia' : m.result === 'joker' ? 'joker' : 'sun'} size={72} /></div>
      <ul className="rows">{m.players.map(p => <li key={p.id}><Avatar member={member(p.id)} size={38} /><span className="grow"><strong>{name(p.id)}</strong><small>{roles[p.role][0]}</small></span><span className={p.alive ? 'status on' : 'status'}>{p.alive ? 'نجا' : 'خرج'}</span></li>)}</ul>
      <p>الجولات: {m.round}. ضحايا المافيا: {m.stats.victims}. أصوات على المافيا: {m.stats.right}. إنقاذات الدكتور: {m.stats.saves}.</p>
      {host ? <>{button('العب مرة أخرى', o.again)}<button className="btn wide" onClick={o.lobby}>تغيير الشخصيات</button></> : <p className="muted">ننتظر المضيف.</p>}
    </>;
  }

  const bubble = (room.settings.announcer ?? true) && m.say && now - m.say.at < 7000 ? m.say : null;
  return (
    <main className={night ? 'match night' : 'match'}>
      <div className="wad" aria-live="polite">{bubble && <p key={bubble.at}><b>مذيع الواد</b>{bubble.text}</p>}</div>
      <p className="phase"><Icon name={night ? 'moon' : 'sun'} size={16} />{m.step === 'cards' ? 'توزيع الأدوار' : `${night ? 'الليلة' : 'النهار'} ${m.round}`}<span>الأحياء {alive.length}</span></p>
      <h2 key={title} className="headline">{title}</h2>
      {my && !my.alive && m.step !== 'end' && <p className="muted">خرجت من اللعبة، وتتابع كمتفرج.</p>}
      {body}
      {my?.alive && m.night.silence && killer(m.players)?.id === me.id && !['mafia', 'cards', 'end'].includes(m.step) && <p className="warn">لك وحدك: مافيا التسكيت سكّت {name(m.night.silence)}.</p>}
      <LeaveButton label="مغادرة المباراة" question="متأكد بدك تطلع؟" note="إذا طلعت ما بتقدر ترجع قبل ما تخلص اللعبة." onLeave={o.leave} />
    </main>
  );
}
