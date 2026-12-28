/** شاشة «مين برا السالفة» و«أمبوستر الكلمة»: البطاقة، الأسئلة أو الكلمات بالدور، التصويت، تخمين الكلمة، ثم النقاط. */
import { useEffect, useState, type ReactNode } from 'react';
import { Avatar, Icon } from '../components/art';
import { LeaveButton } from '../components/ui';
import { actSpy, leaveRoom, toLobby, useDb } from '../backend/api';
import type { Room } from '../backend/types';
import type { Member } from '../data/members';
import { spyCategories } from '../data/spyWords';
import type { SpyAction } from '../game/spy';
import emblem from '../assets/emblem.jpg';

export interface SpyOps { act(a: SpyAction): void; leave(): void; lobby(): void; }

export function SpyScreen({ room, me, ops }: { room: Room; me: Member; ops?: SpyOps }) {
  const db = useDb();
  const o: SpyOps = ops ?? {
    act: a => { void actSpy(room.code, a); }, leave: () => { void leaveRoom(me.id); }, lobby: () => { void toLobby(room.code, me.id); },
  };
  const m = room.spy!;
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState('');
  const host = room.hostId === me.id;
  const playing = m.players.includes(me.id);
  const member = (id: string): Member => db.members.find(x => x.id === id) ?? { id, name: 'عضو سابق', title: '', bio: '' };
  const name = (id: string) => member(id).name;
  const asker = m.order[m.turn];
  const send = (a: SpyAction) => o.act(a);

  useEffect(() => { setChosen(''); window.scrollTo(0, 0); }, [m.step, m.turn, m.lap, m.number]);
  useEffect(() => { setOpen(false); }, [m.number]);
  const words = m.mode === 'impostor';
  const myTurn = m.step === 'ask' && (m.asked ? m.asked === me.id : asker === me.id);
  useEffect(() => { if (myTurn) navigator.vibrate?.([120, 60, 120]); }, [myTurn]);

  const button = (label: string, f: () => void, disabled = false) => <button className="btn gold wide" disabled={disabled} onClick={f}>{label}</button>;
  const skip = (label: string) => host && <button className="link" onClick={() => send({ type: 'skip' })}>{label}</button>;
  const people = (ids: string[], label: string, f: (id: string) => void) => (
    <>
      <div className="picks">{ids.map(id => (
        <button key={id} className="pick" aria-pressed={chosen === id} onClick={() => setChosen(id)}>
          <Avatar member={member(id)} size={40} /><span>{name(id)}</span>
        </button>))}
      </div>
      {button(label, () => { f(chosen); setChosen(''); }, !ids.includes(chosen))}
    </>
  );
  const waiting = (done: string[]) => <small>{done.length} من {m.players.length}</small>;
  const ballots = (
    <ul className="rows ballots">{Object.entries(m.votes).map(([voter, to]) => (
      <li key={voter}><Avatar member={member(voter)} size={30} /><span className="grow"><strong>{name(voter)}</strong></span><span className="arrow">صوّت على</span><b>{name(to)}</b></li>
    ))}</ul>
  );
  const ranking = Object.keys({ ...Object.fromEntries(m.players.map(p => [p, 0])), ...m.totals }).sort((a, b) => (m.totals[b] ?? 0) - (m.totals[a] ?? 0));
  const board = (
    <ol className="rows board">{ranking.map((id, i) => (
      <li key={id}><b>{i + 1}</b><Avatar member={member(id)} size={38} /><span className="grow"><strong>{name(id)}</strong>{m.step === 'result' && m.gained[id] ? <small>+{m.gained[id]} هذه الجولة</small> : null}</span><span className="score">{m.totals[id] ?? 0}</span></li>
    ))}</ol>
  );
  const secret = m.spyId === me.id && !m.word && !m.hidden;

  let title = '', body: ReactNode = null;
  if (m.step === 'cards') {
    title = 'بطاقتك السرية';
    body = <>
      <div className={open ? 'flip open' : 'flip'}>
        <div>
          <button className="face back" onClick={() => setOpen(true)} disabled={open}><img src={emblem} alt="" /><span>افتح بطاقتك</span><small>لا تخلّي حدا يشوف شاشتك</small></button>
          <section className={secret ? 'face front bad' : 'face front'} aria-hidden={!open}>
            {open && <>
              {secret ? <><h2>أنت برا السالفة</h2><p>{words ? 'اسمع كلماتهم واحكي كلمة ما تفضحك.' : 'اسمع الأسئلة وحاول تعرف الكلمة بدون ما تنكشف.'}</p></>
                : <><p className="muted">{m.hidden ? 'كلمتك' : 'السالفة'}</p><h2 className="secret">{m.word}</h2><p>{m.hidden ? 'في واحد كلمته مختلفة، ويمكن تكون أنت.' : 'اكشف اللي برا بدون ما تفضح الكلمة.'}</p></>}
              {playing && button(m.ready.includes(me.id) ? 'أنت مستعد' : 'مستعد', () => send({ type: 'ready' }), m.ready.includes(me.id))}
            </>}
          </section>
        </div>
      </div>
      {waiting(m.ready)}{skip('ابدأ بدون انتظار الباقين')}
    </>;
  } else if (m.step === 'ask' && words) {
    title = asker === me.id ? 'دورك، احكي كلمة وحدة' : 'دور الكلمة';
    body = <>
      <span className={asker === me.id ? 'spot mine' : 'spot'}><Avatar member={member(asker)} size={128} /></span>
      <h2 className="bigname">{name(asker)}</h2>
      {asker === me.id ? button('حكيت كلمتي', () => send({ type: 'done' })) : <p className="muted">اسمعوا كلمته على Discord.</p>}
      <small>{m.turn + 1} من {m.order.length}</small>
      {skip('تخطي هذا الدور')}
    </>;
  } else if (m.step === 'ask') {
    title = m.asked ? (m.asked === me.id ? 'جاوب على السؤال' : 'سؤال وجواب') : asker === me.id ? 'دورك تسأل' : 'دور السؤال';
    body = <>
      <div className="duel">
        <span><Avatar member={member(asker)} size={88} /><strong>{asker === me.id ? 'أنت' : name(asker)}</strong><small>يسأل</small></span>
        <span>{m.asked ? <><Avatar member={member(m.asked)} size={88} /><strong>{m.asked === me.id ? 'أنت' : name(m.asked)}</strong><small>يجاوب</small></> : <><i>؟</i><small>مين؟</small></>}</span>
      </div>
      {!m.asked && asker === me.id && <><p>مين بدك تسأل؟</p>{people(m.players.filter(p => p !== me.id), 'اسأله', t => send({ type: 'ask', target: t }))}</>}
      {m.asked && (asker === me.id || m.asked === me.id) && button('خلص الجواب', () => send({ type: 'done' }))}
      {m.asked && asker !== me.id && m.asked !== me.id && <p className="muted">اسمعوا الجواب على Discord.</p>}
      <small>سؤال {m.turn + 1} من {m.order.length}</small>
      {skip('تخطي هذا الدور')}
    </>;
  } else if (m.step === 'decide') {
    title = words ? 'خلصت جولة الكلمات' : 'خلصت جولة الأسئلة';
    body = <>
      {playing && (me.id in m.again
        ? <p className="verdict">اخترت: {m.again[me.id] ? (words ? 'جولة كلمات ثانية' : 'جولة أسئلة ثانية') : 'نصوت'}</p>
        : <>{button('يلا نصوت', () => send({ type: 'decide', again: false }))}<button className="btn wide" onClick={() => send({ type: 'decide', again: true })}>{words ? 'جولة كلمات ثانية' : 'جولة أسئلة ثانية'}</button></>)}
      <p className="muted">الأغلبية تقرر، وعند التعادل جولة ثانية.</p>
      {waiting(Object.keys(m.again))}{skip('احسم الآن')}
    </>;
  } else if (m.step === 'vote') {
    title = words ? 'مين الأمبوستر؟' : 'مين برا السالفة؟';
    body = <>
      {playing && (m.voted.includes(me.id)
        ? <p className="verdict">صوّتت على {name(m.votes[me.id])}</p>
        : people(m.players.filter(p => p !== me.id), 'صوّت', t => send({ type: 'vote', target: t })))}
      <p className="muted">الأصوات تنكشف لما يصوّت الجميع.</p>
      {waiting(m.voted)}{skip('اقفل التصويت')}
    </>;
  } else if (m.step === 'guess') {
    const isSpy = m.spyId === me.id;
    title = isSpy ? 'انكشفت البطاقة، خمّن السالفة' : `${name(m.spyId)} كان برا السالفة`;
    body = <>
      {!isSpy && <><span className="spot"><Avatar member={member(m.spyId)} size={96} /></span><p className="muted">ننتظره يختار السالفة.</p></>}
      <div className="words">{m.choices.map(w => (
        <button key={w} className="pick" disabled={!isSpy} aria-pressed={chosen === w} onClick={() => setChosen(w)}>{w}</button>
      ))}</div>
      {isSpy && button('هاي هي السالفة', () => send({ type: 'guess', word: chosen }), !m.choices.includes(chosen))}
      {ballots}{skip('احسب النقاط بدون تخمين')}
    </>;
  } else if (m.step === 'result') {
    title = m.note ? 'ألغيت الجولة' : 'نتيجة الجولة';
    body = <>
      {m.note ? <p className="warn">{m.note}</p> : <>
        <p className="verdict">السالفة: {m.word}</p>
        {m.hidden && <p>كلمة اللي برا كانت: {m.decoy}</p>}
        <p>اللي برا: {name(m.spyId)}. {m.guess === null ? 'ما خمّن.' : m.guess === m.word ? 'وعرف السالفة.' : `خمّن «${m.guess}» وغلط.`}</p>
      </>}
      {board}{!m.note && ballots}
      {host ? <>{button('جولة جديدة', () => send({ type: 'nextRound' }), m.players.length < 3)}<button className="btn wide" onClick={() => send({ type: 'finish' })}>إنهاء وإعلان الفائز</button></> : <p className="muted">ننتظر المضيف.</p>}
    </>;
  } else {
    const best = Math.max(0, ...ranking.map(id => m.totals[id] ?? 0));
    const winners = best ? ranking.filter(id => m.totals[id] === best) : [];
    title = !winners.length ? 'ما حدا سجّل نقاط' : winners.length > 1 ? 'تعادل على الصدارة' : 'الفائز';
    body = <>
      {winners.map(id => <div key={id} className="center"><span className="spot mine"><Avatar member={member(id)} size={110} /></span><h2 className="bigname">{name(id)}</h2></div>)}
      {board}
      {host ? button('لعبة جديدة', o.lobby) : <p className="muted">ننتظر المضيف.</p>}
    </>;
  }

  return (
    <main className="match">
      <p className="phase"><Icon name={words ? 'impostor' : 'spy'} size={16} />{spyCategories[m.category].name}<span>الجولة {m.number}{m.step === 'ask' && m.lap > 1 ? `، لفة ${m.lap}` : ''}</span></p>
      <h2 key={title} className="headline">{title}</h2>
      {body}
      {m.step !== 'cards' && m.step !== 'result' && m.step !== 'end' && playing && (
        <details className="peek"><summary>ذكّرني ببطاقتي</summary><p>{secret ? 'أنت برا السالفة' : m.word}</p></details>
      )}
      <LeaveButton label="مغادرة اللعبة" question="متأكد بدك تطلع؟" note="إذا طلعت ما بتقدر ترجع قبل ما تخلص اللعبة." onLeave={o.leave} />
    </main>
  );
}
