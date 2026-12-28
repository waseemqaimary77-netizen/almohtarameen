/** تجربة «مين برا السالفة» على جهازك فقط مع لاعبين وهميين. */
import { useEffect, useState } from 'react';
import { useDb } from '../backend/api';
import type { Room } from '../backend/types';
import type { Member } from '../data/members';
import { random } from '../game/engine';
import { defaultSettings } from '../game/balance';
import { applySpy, newSpy, spyView, type SpyAction, type SpyMatch, type SpyOptions } from '../game/spy';
import { SpyScreen } from './Spy';

/** حركة واحدة للاعبين الوهميين. */
function botMove(m: SpyMatch, me: string) {
  const bots = m.players.filter(p => p !== me);
  const others = (id: string) => m.players.filter(p => p !== id);
  const move = (id: string, a: SpyAction) => applySpy(m, id, a, false, 'random');
  if (m.step === 'cards') { const b = bots.find(p => !m.ready.includes(p)); if (b) move(b, { type: 'ready' }); }
  else if (m.step === 'ask' && m.mode === 'impostor') { if (m.order[m.turn] !== me) move(m.order[m.turn], { type: 'done' }); }
  else if (m.step === 'ask') {
    const asker = m.order[m.turn];
    if (!m.asked) { if (asker !== me) move(asker, { type: 'ask', target: random(others(asker)) }); }
    else if (asker !== me && m.asked !== me) move(asker, { type: 'done' });
  } else if (m.step === 'decide') { const b = bots.find(p => !(p in m.again)); if (b) move(b, { type: 'decide', again: false }); }
  else if (m.step === 'vote') { const b = bots.find(p => !(p in m.votes)); if (b) move(b, { type: 'vote', target: random(others(b)) }); }
  else if (m.step === 'guess' && m.spyId !== me) move(m.spyId, { type: 'guess', word: random(m.choices) });
}

export function SpyDemo({ me, onExit, options }: { me: Member; onExit: () => void; options: SpyOptions }) {
  const db = useDb();
  const ids = [me.id, ...db.members.filter(m => m.id !== me.id).slice(0, 4).map(m => m.id)];
  const [match, setMatch] = useState<SpyMatch>(() => newSpy(ids, 'random', undefined, options));
  const change = (fn: (m: SpyMatch) => void) => setMatch(current => { const next = structuredClone(current); fn(next); return next; });
  useEffect(() => {
    const t = setTimeout(() => change(m => botMove(m, me.id)), match.step === 'ask' ? 1800 : match.step === 'guess' ? 3500 : 800);
    return () => clearTimeout(t);
  }, [match]);
  const room: Room = { code: 'DEMO', game: options.mode, hostId: me.id, max: ids.length, playerIds: ids, settings: defaultSettings, createdAt: 0, spy: spyView(match, me.id) };
  return (
    <>
      <p className="trial-tag">وضع تجريبي: اللاعبون الآخرون وهميون</p>
      <SpyScreen room={room} me={me} ops={{
        act: a => change(m => applySpy(m, me.id, a, true, 'random')), leave: onExit, lobby: () => setMatch(newSpy(ids, 'random', undefined, options)),
      }} />
    </>
  );
}
