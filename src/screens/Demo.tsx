/** الوضع التجريبي: مباراة على جهازك فقط، باقي اللاعبين وهميون. لا تُحفظ ولا تدخل في الإحصائيات. */
import { useEffect, useState } from 'react';
import { Icon, roleIcon } from '../components/art';
import { useDb } from '../backend/api';
import type { Room } from '../backend/types';
import { seedAnnouncements } from '../data/announcements';
import type { Member } from '../data/members';
import { checkBalance, defaultSettings, optionalRoles } from '../game/balance';
import { isMafia, killer, random } from '../game/engine';
import { apply, needsTick, newMatch, tick, type Action, type Match } from '../game/match';
import { MatchScreen } from './Match';
import { SpyDemo } from './SpyDemo';
import { StandDemo } from './StandDemo';

export function Demo({ me, onExit }: { me: Member; onExit: () => void }) {
  const [game, setGame] = useState<'mafia' | 'spy' | 'impostor' | 'decoy' | 'stand' | null>(null);
  if (game === 'mafia') return <MafiaDemo me={me} onExit={onExit} />;
  if (game === 'stand') return <StandDemo me={me} onExit={onExit} />;
  if (game) return <SpyDemo me={me} onExit={onExit} options={{ mode: game === 'spy' ? 'spy' : 'impostor', hidden: game === 'decoy' }} />;
  return (
    <main className="page narrow">
      <h2>الوضع التجريبي</h2>
      <p className="muted">العب وحدك مع لاعبين وهميين.</p>
      <div className="actions">
        <button className="btn gold wide big" onClick={() => setGame('mafia')}>مافيا المحترمين</button>
        <button className="btn gold wide big" onClick={() => setGame('spy')}>مين برا السالفة</button>
        <button className="btn gold wide big" onClick={() => setGame('impostor')}>أمبوستر الكلمة</button>
        <button className="btn wide" onClick={() => setGame('decoy')}>أمبوستر الكلمة بكلمة مختلفة</button>
        <button className="btn gold wide big" onClick={() => setGame('stand')}>صاحب الموقف</button>
        <button className="link" onClick={onExit}>رجوع</button>
      </div>
    </main>
  );
}

/** يطبق حركة على نسخة من المباراة. */
function step(m: Match, actor: string, action: Action, selfHeal: boolean, host: boolean) {
  apply(m, actor, action, seedAnnouncements, { selfHeal, host });
  if (m.night.checked) m.night.checkedMafia = isMafia(m.players.find(p => p.id === m.night.checked)!.role);
}

/** حركة واحدة للاعبين الوهميين، بقرارات عشوائية. */
function botMove(m: Match, me: string, selfHeal: boolean) {
  const alive = m.players.filter(p => p.alive);
  const bots = alive.filter(p => p.id !== me);
  const targets = alive.filter(p => !isMafia(p.role));
  const move = (id: string, a: Action) => step(m, id, a, selfHeal, false);
  if (m.step === 'cards') {
    const next = bots.find(p => !m.ready.includes(p.id));
    if (next) move(next.id, { type: 'ready' });
  } else if (m.step === 'mafia') {
    const spy = bots.find(p => p.role === 'spy'), boss = bots.find(p => p.id === killer(m.players)?.id), mute = bots.find(p => p.role === 'silencer');
    if (spy && boss !== spy && !m.night.suggestion && !m.night.victim) move(spy.id, { type: 'suggest', target: random(targets).id });
    else if (boss && !m.night.victim) move(boss.id, { type: 'victim', target: m.night.suggestion ?? random(targets).id });
    else if (mute && !m.night.silence) move(mute.id, { type: 'silence', target: random(alive).id });
  } else if (m.step === 'doctor') {
    const d = bots.find(p => p.role === 'doctor');
    if (d) move(d.id, { type: 'save', target: random(alive.filter(p => p.id !== m.lastSave && (selfHeal || p.id !== d.id))).id });
  } else if (m.step === 'detective') {
    const d = bots.find(p => p.role === 'detective');
    if (d) move(d.id, m.night.checked ? { type: 'next' } : { type: 'check', target: random(alive.filter(p => p.id !== d.id)).id });
  } else if (m.step === 'sniper' && !m.shotUsed) {
    const s = bots.find(p => p.role === 'sniper');
    if (s) move(s.id, random([0, 0, 0, 1]) ? { type: 'shot', target: random(alive.filter(p => p.id !== s.id)).id } : { type: 'hold' });
  } else if (m.step === 'talk') {
    const speaker = m.order[m.turn];
    if (speaker !== me) move(speaker, { type: 'next' });
  } else if (m.step === 'vote') {
    const voter = m.order[m.turn];
    if (voter !== me) {
      const keep = m.revising && voter in m.votes && random([1, 1, 0]);
      move(voter, { type: 'vote', target: keep ? m.votes[voter] : random([...alive.filter(p => p.id !== voter).map(p => p.id), null]) });
    }
  } else if (m.step === 'defense') {
    if (m.queue[0] !== me) move(m.queue[0], { type: 'next' });
  }
}

const delays: Partial<Record<Match['step'], number>> = { cards: 500, talk: 3000, vote: 1600, defense: 6000 };

function MafiaDemo({ me, onExit }: { me: Member; onExit: () => void }) {
  const db = useDb();
  const [count, setCount] = useState(7);
  const [settings, setSettings] = useState(defaultSettings);
  const [match, setMatch] = useState<Match | null>(null);
  const others = db.members.filter(m => m.id !== me.id);
  const ids = [me.id, ...others.slice(0, count - 1).map(m => m.id)];
  const { errors, warnings } = checkBalance(count, settings);
  const change = (fn: (m: Match) => void) => setMatch(current => { if (!current) return current; const next = structuredClone(current); fn(next); return next; });
  const start = () => setMatch(newMatch(ids, optionalRoles.filter(r => settings[r.key]).map(r => r.key)));

  useEffect(() => { window.scrollTo(0, 0); }, [!match]);
  // مؤقتات المباراة وتعليقات المذيع
  useEffect(() => {
    const t = setInterval(() => setMatch(m => {
      if (!m || !needsTick(m)) return m;
      const next = structuredClone(m); tick(next, seedAnnouncements, settings.announcer); return next;
    }), 500);
    return () => clearInterval(t);
  }, [settings.announcer]);
  // اللاعبون الوهميون يتحركون واحداً واحداً
  useEffect(() => {
    if (!match) return;
    const t = setTimeout(() => change(m => botMove(m, me.id, settings.doctorSelfHeal)), delays[match.step] ?? 1500);
    return () => clearTimeout(t);
  }, [match]);

  if (match) {
    const room: Room = { code: 'DEMO', game: 'mafia', hostId: me.id, max: count, playerIds: match.players.map(p => p.id), settings, createdAt: 0, match };
    return (
      <>
        <p className="trial-tag">وضع تجريبي: اللاعبون الآخرون وهميون</p>
        <MatchScreen room={room} me={me} ops={{
          act: a => change(m => step(m, me.id, a, settings.doctorSelfHeal, true)),
          leave: onExit, again: start, lobby: () => setMatch(null),
        }} />
      </>
    );
  }

  return (
    <main className="page narrow">
      <h2>الوضع التجريبي</h2>
      <p className="muted">أنت {me.name}، والباقون وهميون وقراراتهم عشوائية.</p>
      <div className="stepper">
        <span>عدد اللاعبين</span>
        <button aria-label="أقل" disabled={count <= 5} onClick={() => setCount(count - 1)}>−</button>
        <output>{count}</output>
        <button aria-label="أكثر" disabled={count >= db.members.length} onClick={() => setCount(count + 1)}>+</button>
      </div>
      {[...optionalRoles.map(r => [r.key, r.name, r.desc, roleIcon[r.key]] as const),
        ['doctorSelfHeal', 'الدكتور يحمي نفسه', 'يسمح للدكتور باختيار نفسه.', 'doctor'] as const,
        ['announcer', 'مذيع الواد', 'تعليقات نصية أثناء المباراة.', 'moon'] as const,
      ].map(([key, label, desc, icon]) => (
        <label key={key} className={settings[key] ? 'toggle on' : 'toggle'}>
          <span className="badge"><Icon name={icon} /></span>
          <span className="grow"><strong>{label}</strong><small>{desc}</small></span>
          <input type="checkbox" role="switch" checked={settings[key]} onChange={e => setSettings({ ...settings, [key]: e.target.checked })} />
        </label>
      ))}
      {errors.map(t => <p key={t} className="error">{t}</p>)}
      {warnings.map(t => <p key={t} className="warn">{t}</p>)}
      <div className="actions">
        <button className="btn gold wide big" disabled={errors.length > 0} onClick={start}>بدء التجربة</button>
        <button className="link" onClick={onExit}>رجوع</button>
      </div>
    </main>
  );
}
