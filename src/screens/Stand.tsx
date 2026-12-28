/** شاشة «صاحب الموقف». */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar, Icon } from '../components/art';
import { LeaveButton } from '../components/ui';
import { actStand, leaveRoom, toLobby, useDb } from '../backend/api';
import type { Room } from '../backend/types';
import type { Member } from '../data/members';
import { showList, STAND_MIN, STAND_TEXT, type StandAction } from '../game/stand';

export interface StandOps { act(a: StandAction): void; leave(): void; lobby(): void; }

export function StandScreen({ room, me, ops }: { room: Room; me: Member; ops?: StandOps }) {
  const db = useDb();
  const o: StandOps = ops ?? {
    act: a => { void actStand(room.code, a); }, leave: () => { void leaveRoom(me.id); }, lobby: () => { void toLobby(room.code, me.id); },
  };
  const m = room.stand!;
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState('');
  const [now, setNow] = useState(Date.now());
  const host = room.hostId === me.id;
  const playing = m.players.includes(me.id);
  const member = (id: string): Member => db.members.find(x => x.id === id) ?? { id, name: 'عضو سابق', title: '', bio: '' };
  const name = (id: string) => member(id).name;
  const speaker = m.order[m.turn];
  const left = m.deadline ? Math.max(0, Math.ceil((m.deadline - now) / 1000)) : null;

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  useEffect(() => { setText(''); setChosen(''); }, [m.number, m.situation]);
  useEffect(() => { window.scrollTo(0, 0); }, [m.step, m.turn, m.number]);
  const latest = useRef<HTMLLIElement>(null);
  useEffect(() => { latest.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [m.step, m.shown]);
  const myTurn = m.step === 'talk' && speaker === me.id;
  useEffect(() => { if (myTurn) navigator.vibrate?.([120, 60, 120]); }, [myTurn]);

  const skip = (label: string) => host && <button className="link" onClick={() => o.act({ type: 'skip' })}>{label}</button>;
  const pending = (done: string[]) => {
    const rest = m.players.filter(id => !done.includes(id));
    return <p className="muted">أرسل {done.length} من {m.players.length}{rest.length > 0 && `. ننتظر: ${rest.map(name).join('، ')}`}</p>;
  };
  const quote = <blockquote className="quote">{m.answer}</blockquote>;
  const ranking = [...new Set([...m.players, ...Object.keys(m.totals)])].sort((a, b) => (m.totals[b] ?? 0) - (m.totals[a] ?? 0));
  const board = (
    <ol className="rows board">{ranking.map((id, i) => (
      <li key={id}><b>{i + 1}</b><Avatar member={member(id)} size={38} /><span className="grow"><strong>{name(id)}</strong>{m.step === 'result' && m.gained[id] ? <small>+{m.gained[id]} هذه الجولة</small> : null}</span><span className="score">{m.totals[id] ?? 0}</span></li>
    ))}</ol>
  );

  let title = '', body: ReactNode = null;
  if (m.step === 'write') {
    title = 'شو رح تعمل؟';
    body = <>
      <p className="situation">{m.situation}</p>
      {!playing ? null : me.id in m.answers
        ? <><p className="verdict">وصلت إجابتك</p><blockquote className="quote small">{m.answers[me.id]}</blockquote></>
        : <form className="stack answer" onSubmit={e => { e.preventDefault(); if (text.trim()) o.act({ type: 'answer', text }); }}>
            <textarea rows={3} maxLength={STAND_TEXT} aria-label="إجابتك" placeholder="اكتب إجابتك السرية…" value={text} onChange={e => setText(e.target.value)} />
            <small>{text.length} من {STAND_TEXT}. ما بتقدر تعدلها بعد الإرسال.</small>
            <button className="btn gold wide" disabled={!text.trim()}>أرسل إجابتي</button>
          </form>}
      {pending(m.answered)}
    </>;
  } else if (m.step === 'talk') {
    title = myTurn ? 'دورك، مين صاحب الموقف؟' : 'النقاش';
    body = <>
      <p className="situation small">{m.situation}</p>
      {quote}
      <span className={myTurn ? 'spot mine' : 'spot'}><Avatar member={member(speaker)} size={84} /></span>
      <p className="verdict">{myTurn ? 'احكي تخمينك على Discord' : `الدور على ${name(speaker)}`}</p>
      <small>{m.turn + 1} من {m.order.length}</small>
      {myTurn && <button className="btn gold wide" onClick={() => o.act({ type: 'done' })}>خلصت</button>}
      {skip('تخطي هذا الدور')}
    </>;
  } else if (m.step === 'vote') {
    title = 'مين كتبها؟';
    body = <>
      {quote}
      {!playing ? null : me.id in m.votes
        ? <p className="verdict">صوّتت على {name(m.votes[me.id])}</p>
        : <>
          <div className="picks">{m.players.filter(id => id !== me.id).map(id => (
            <button key={id} className="pick" aria-pressed={chosen === id} onClick={() => setChosen(id)}><Avatar member={member(id)} size={40} /><span>{name(id)}</span></button>
          ))}</div>
          <button className="btn gold wide" disabled={!m.players.includes(chosen)} onClick={() => o.act({ type: 'vote', target: chosen })}>أرسل صوتي</button>
          <small>التصويت سري، وما بتقدر تغيره.</small>
        </>}
      {pending(m.voted)}
      {skip('اقفل التصويت')}
    </>;
  } else if (m.step === 'result') {
    title = m.note ? 'ألغيت الجولة' : 'صاحب الموقف هو…';
    body = <>
      {m.note ? <p className="warn">{m.note}</p> : <>
        <span className="spot mine"><Avatar member={member(m.authorId)} size={96} /></span>
        <h2 className="bigname">{name(m.authorId)}</h2>
        {quote}
        <p className="verdict">{m.gained[m.authorId] ? 'ما حدا عرفه، وأخذ نقطتين.' : `عرفه ${Object.keys(m.gained).map(name).join('، ')}.`}</p>
        <ul className="rows ballots">{Object.entries(m.votes).map(([voter, to]) => (
          <li key={voter}><Avatar member={member(voter)} size={30} /><span className="grow"><strong>{name(voter)}</strong></span><span className="arrow">صوّت على</span><b>{name(to)}</b></li>
        ))}</ul>
      </>}
      <h3 className="section">الترتيب</h3>{board}
      {host ? <button className="btn gold wide" onClick={() => o.act({ type: 'next' })}>اعرض إجابات الشباب</button> : <p className="muted">ننتظر المضيف.</p>}
    </>;
  } else if (m.step === 'show') {
    const list = showList(m);
    const last = m.shown >= list.length;
    title = 'إجابات الشباب';
    body = <>
      <p className="situation small">{m.situation}</p>
      <ol className="reveal">{list.slice(0, m.shown).map((id, i) => (
        <li key={id} ref={i === m.shown - 1 ? latest : undefined}>
          <span className="who"><Avatar member={member(id)} size={34} /><strong>{name(id)}</strong>{id === m.authorId && <small>صاحب الموقف</small>}</span>
          <blockquote className="quote">{m.answers[id]}</blockquote>
        </li>
      ))}</ol>
      <small>{Math.min(m.shown, list.length)} من {list.length}</small>
      {host ? <>
        <button className="btn gold wide" onClick={() => o.act({ type: 'next' })}>{!last ? 'الإجابة التالية' : m.number >= m.settings.rounds || m.players.length < STAND_MIN ? 'النتائج النهائية' : 'الجولة التالية'}</button>
        {!last && <button className="link" onClick={() => o.act({ type: 'skip' })}>تخطي العرض</button>}
      </> : <p className="muted">المضيف بقلّب الإجابات.</p>}
    </>;
  } else {
    const best = Math.max(0, ...ranking.map(id => m.totals[id] ?? 0));
    const winners = best ? ranking.filter(id => m.totals[id] === best) : [];
    title = winners.length ? 'خبير كشف المحترمين' : 'ما حدا سجّل نقاط';
    body = <>
      {m.note && <p className="warn">{m.note}</p>}
      <div className="winners">{winners.map(id => <div key={id} className="center"><span className="spot mine"><Avatar member={member(id)} size={100} /></span><h2 className="bigname">{name(id)}</h2></div>)}</div>
      {board}
      <details className="panel recap"><summary>مواقف هذه اللعبة</summary>
        {m.history.map((h, i) => <p key={i}><span className="muted">{h.situation}</span><br />«{h.answers[h.authorId]}» <b>{name(h.authorId)}</b></p>)}
      </details>
      {host ? <><button className="btn gold wide" disabled={m.players.length < STAND_MIN} onClick={() => o.act({ type: 'again' })}>العب مرة أخرى</button><button className="btn wide" onClick={o.lobby}>تغيير الإعدادات</button></> : <p className="muted">ننتظر المضيف.</p>}
    </>;
  }

  return (
    <main className="match">
      <p className="phase"><Icon name="stand" size={16} />صاحب الموقف<span>الجولة {m.number} من {m.settings.rounds}</span></p>
      {left !== null && m.step !== 'result' && m.step !== 'show' && m.step !== 'end' && <p className={left <= 10 ? 'clock low' : 'clock'} role="timer">{left}</p>}
      <h2 key={title} className="headline">{title}</h2>
      {body}
      <LeaveButton label="مغادرة اللعبة" question="متأكد بدك تطلع؟" note="إذا طلعت ما بتقدر ترجع قبل ما تخلص اللعبة." onLeave={o.leave} />
    </main>
  );
}
