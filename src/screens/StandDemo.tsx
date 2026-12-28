/** تجربة «صاحب الموقف» على جهازك فقط مع لاعبين وهميين. */
import { useEffect, useState } from 'react';
import { useDb } from '../backend/api';
import type { Room } from '../backend/types';
import type { Member } from '../data/members';
import { random } from '../game/engine';
import { defaultSettings } from '../game/balance';
import { applyStand, newStand, standDefaults, standNeedsTick, standView, tickStand, type StandAction, type StandMatch } from '../game/stand';
import { StandScreen } from './Stand';
import { StandOptions } from './StandSettings';

const lines = ['بعمل حالي مش منتبه وبكمل', 'برن على أمي', 'بضحك قبل ما يضحكوا علي', 'بقول إني كنت بمزح', 'بختفي من المنطقة شهر', 'بطلب شهود', 'بحكي: هاد أخوي التوأم'];

function botMove(m: StandMatch, me: string) {
  const move = (id: string, a: StandAction) => applyStand(m, id, a, false);
  if (m.step === 'write') { const b = m.players.find(p => p !== me && !(p in m.answers)); if (b) move(b, { type: 'answer', text: random(lines) }); }
  else if (m.step === 'talk') { if (m.order[m.turn] !== me) move(m.order[m.turn], { type: 'done' }); }
  else if (m.step === 'vote') { const b = m.players.find(p => p !== me && !(p in m.votes)); if (b) move(b, { type: 'vote', target: random(m.players.filter(p => p !== b)) }); }
}

export function StandDemo({ me, onExit }: { me: Member; onExit: () => void }) {
  const db = useDb();
  const ids = [me.id, ...db.members.filter(m => m.id !== me.id).slice(0, 4).map(m => m.id)];
  const [settings, setSettings] = useState({ ...standDefaults, rounds: 3 });
  const [match, setMatch] = useState<StandMatch | null>(null);
  const change = (fn: (m: StandMatch) => void) => setMatch(current => { if (!current) return current; const next = structuredClone(current); fn(next); return next; });

  useEffect(() => {
    if (!match) return;
    const t = setTimeout(() => change(m => botMove(m, me.id)), match.step === 'talk' ? 2500 : 900);
    return () => clearTimeout(t);
  }, [match]);
  useEffect(() => {
    const t = setInterval(() => setMatch(m => { if (!m || !standNeedsTick(m)) return m; const next = structuredClone(m); tickStand(next); return next; }), 500);
    return () => clearInterval(t);
  }, []);

  if (!match) return (
    <main className="page narrow">
      <h2>تجربة صاحب الموقف</h2>
      <p className="muted">أنت {me.name}، والباقون وهميون وإجاباتهم جاهزة مسبقاً.</p>
      <StandOptions value={settings} disabled={false} onChange={setSettings} />
      <div className="actions">
        <button className="btn gold wide big" onClick={() => setMatch(newStand(ids, settings))}>بدء التجربة</button>
        <button className="link" onClick={onExit}>رجوع</button>
      </div>
    </main>
  );
  const room: Room = { code: 'DEMO', game: 'stand', hostId: me.id, max: ids.length, playerIds: ids, settings: defaultSettings, createdAt: 0, stand: standView(match, me.id) };
  return (
    <>
      <p className="trial-tag">وضع تجريبي: اللاعبون الآخرون وهميون</p>
      <StandScreen room={room} me={me} ops={{ act: a => change(m => applyStand(m, me.id, a, true)), leave: onExit, lobby: () => setMatch(null) }} />
    </>
  );
}
