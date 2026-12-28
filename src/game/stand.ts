/** قواعد «صاحب الموقف»: يكتب الجميع، يختار الخادم إجابة، نقاش بالدور، تصويت سري، ثم الكشف. */
import { random, shuffle } from './engine';
import { situations } from '../data/situations';

export const STAND_MIN = 3;
export const STAND_TEXT = 200;
export const standTimes = { write: [0, 45, 60, 90, 120], talk: [0, 30, 45, 60, 90], vote: [0, 30, 45, 60] } as const;
export const MAX_ROUNDS = 20;
export interface StandSettings { rounds: number; write: number; talk: number; vote: number; } // الثواني، و0 بلا مؤقت
export const standDefaults: StandSettings = { rounds: 5, write: 0, talk: 0, vote: 0 };

export function cleanSettings(x: Partial<Record<keyof StandSettings, unknown>> | undefined): StandSettings {
  const time = (k: 'write' | 'talk' | 'vote') => ((standTimes[k] as readonly unknown[]).includes(x?.[k]) ? x![k] as number : 0);
  const rounds = Math.floor(Number(x?.rounds)) || standDefaults.rounds;
  return { rounds: Math.max(1, Math.min(MAX_ROUNDS, rounds)), write: time('write'), talk: time('talk'), vote: time('vote') };
}

export interface StandRound { situation: string; answers: Record<string, string>; authorId: string; votes: Record<string, string>; gained: Record<string, number>; note: string; }
export interface StandMatch {
  step: 'write' | 'talk' | 'vote' | 'result' | 'show' | 'end';
  shown: number; // كم إجابة انعرضت بعد الكشف
  settings: StandSettings; players: string[]; number: number; situation: string; used: string[];
  answers: Record<string, string>; answered: string[]; authorId: string; answer: string;
  order: string[]; turn: number; votes: Record<string, string>; voted: string[];
  gained: Record<string, number>; totals: Record<string, number>; history: StandRound[]; note: string; deadline: number;
}
export type StandAction = { type: 'skip' | 'next' | 'again' | 'done' }
  | { type: 'answer'; text: string } | { type: 'vote'; target: string };

const until = (seconds: number) => (seconds ? Date.now() + seconds * 1000 : 0);

function startRound(m: StandMatch) {
  let fresh = situations.filter(s => !m.used.includes(s));
  if (!fresh.length) { m.used = []; fresh = situations; }
  m.situation = random(fresh); m.used.push(m.situation);
  Object.assign(m, { step: 'write', number: m.number + 1, answers: {}, answered: [], authorId: '', answer: '', order: [], turn: 0, votes: {}, voted: [], gained: {}, note: '', shown: 0, deadline: until(m.settings.write) });
}
export function newStand(ids: string[], settings: StandSettings, used: string[] = []): StandMatch {
  const m: StandMatch = {
    step: 'write', settings, players: [...ids], number: 0, situation: '', used: [...used], answers: {}, answered: [], authorId: '', answer: '',
    order: [], turn: 0, votes: {}, voted: [], gained: {}, totals: {}, history: [], note: '', shown: 0, deadline: 0,
  };
  startRound(m);
  return m;
}

/** اختيار الإجابة العشوائية، ويحدث في الخادم فقط. */
function choose(m: StandMatch) {
  m.authorId = random(Object.keys(m.answers)); m.answer = m.answers[m.authorId];
  m.step = 'talk'; m.order = shuffle([...m.players]); m.turn = 0; m.deadline = until(m.settings.talk);
}
function startVote(m: StandMatch) { m.step = 'vote'; m.deadline = until(m.settings.vote); }
function nextTurn(m: StandMatch) { if (++m.turn >= m.order.length) startVote(m); else m.deadline = until(m.settings.talk); }
function finishRound(m: StandMatch) {
  const gained: Record<string, number> = {};
  for (const [voter, target] of Object.entries(m.votes)) if (voter !== m.authorId && target === m.authorId) gained[voter] = 1;
  if (!Object.keys(gained).length) gained[m.authorId] = 2;
  for (const [id, n] of Object.entries(gained)) m.totals[id] = (m.totals[id] ?? 0) + n;
  m.gained = gained; m.step = 'result'; m.deadline = 0;
  m.history.push({ situation: m.situation, answers: { ...m.answers }, authorId: m.authorId, votes: { ...m.votes }, gained, note: '' });
}
/** ينتقل عندما يرسل الجميع. */
function settle(m: StandMatch) {
  if (m.step === 'write' && m.players.every(id => id in m.answers)) choose(m);
  else if (m.step === 'vote' && m.players.every(id => id in m.votes)) finishRound(m);
}

/** ترتيب عرض الإجابات: ترتيب أدوار النقاش. */
export const showList = (m: StandMatch) => m.order.filter(id => m.answered.includes(id));
function advance(m: StandMatch) { if (m.number >= m.settings.rounds || m.players.length < STAND_MIN) m.step = 'end'; else startRound(m); }

export function applyStand(m: StandMatch, actor: string, a: StandAction, host: boolean) {
  if (host && a.type === 'next' && m.step === 'result') { if (showList(m).length) { m.step = 'show'; m.shown = 1; } else advance(m); return; }
  if (host && m.step === 'show' && (a.type === 'next' || a.type === 'skip')) {
    if (a.type === 'next' && m.shown < showList(m).length) m.shown++; else advance(m);
    return;
  }
  if (host && a.type === 'again' && m.step === 'end') {
    if (m.players.length >= STAND_MIN) Object.assign(m, newStand(m.players, m.settings, m.used));
    return;
  }
  // تخطي المضيف للنقاش والتصويت فقط: الكتابة لا تُتجاوز قبل إرسال الجميع (إلا بالمؤقت)
  if (host && a.type === 'skip') { if (m.step === 'talk') nextTurn(m); else if (m.step === 'vote') finishRound(m); return; }
  if (!m.players.includes(actor)) return;
  if (m.step === 'write' && a.type === 'answer') {
    const text = String(a.text ?? '').trim().slice(0, STAND_TEXT);
    if (!text || actor in m.answers) return;
    m.answers[actor] = text; m.answered.push(actor);
  } else if (m.step === 'talk' && a.type === 'done') { if (m.order[m.turn] === actor) nextTurn(m); return; }
  else if (m.step === 'vote' && a.type === 'vote') {
    if (actor in m.votes || a.target === actor || !m.players.includes(a.target)) return;
    m.votes[actor] = a.target; m.voted.push(actor);
  } else return;
  settle(m);
}

export const standNeedsTick = (m: StandMatch) => m.deadline > 0 && Date.now() >= m.deadline && m.step !== 'result' && m.step !== 'show' && m.step !== 'end';
export function tickStand(m: StandMatch) {
  if (!standNeedsTick(m)) return;
  if (m.step === 'write') { if (Object.keys(m.answers).length) choose(m); else m.deadline = until(m.settings.write); }
  else if (m.step === 'talk') nextTurn(m);
  else finishRound(m);
}

/** لاعب غادر أثناء اللعب. */
export function dropStand(m: StandMatch, id: string) {
  if (!m.players.includes(id) || m.step === 'end') return;
  const speaker = m.order[m.turn];
  m.players = m.players.filter(p => p !== id);
  const at = m.order.indexOf(id);
  m.order = m.order.filter(p => p !== id);
  if (at >= 0 && at < m.turn) m.turn--;
  delete m.answers[id]; delete m.votes[id];
  m.answered = m.answered.filter(p => p !== id); m.voted = m.voted.filter(p => p !== id);
  if (m.step === 'result' || m.step === 'show') return;
  if (m.players.length < STAND_MIN) { m.step = 'end'; m.note = 'اللاعبون أقل من ثلاثة، فانتهت اللعبة.'; m.deadline = 0; return; }
  if (id === m.authorId) { m.note = 'صاحب الإجابة غادر، فألغيت الجولة بدون نقاط.'; m.gained = {}; m.votes = {}; m.step = 'result'; m.deadline = 0; return; }
  if (m.step === 'talk' && speaker === id) { if (m.turn >= m.order.length) startVote(m); else m.deadline = until(m.settings.talk); }
  settle(m);
}

/** ما يحق للاعب رؤيته: إجابته وصوته فقط، ولا يُعرف صاحب الإجابة قبل الكشف. */
export function standView(m: StandMatch, me: string): StandMatch {
  const open = m.step === 'result' || m.step === 'end';
  const own = <T,>(r: Record<string, T>): Record<string, T> => (me in r ? { [me]: r[me] } : {});
  // بعد الكشف تنفتح الإجابات واحدة واحدة
  const revealed = m.step === 'show' ? Object.fromEntries(showList(m).slice(0, m.shown).map(id => [id, m.answers[id]])) : {};
  return {
    ...m, used: [], answers: { ...revealed, ...own(m.answers) },
    authorId: open || m.step === 'show' ? m.authorId : '',
    votes: open || m.step === 'show' ? m.votes : own(m.votes),
    history: m.step === 'end' ? m.history.map(h => ({ ...h, answers: h.authorId in h.answers ? { [h.authorId]: h.answers[h.authorId] } : {}, votes: {} })) : [],
  };
}
