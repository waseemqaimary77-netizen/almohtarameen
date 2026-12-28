/** قواعد «مين برا السالفة» و«أمبوستر الكلمة» (الفرق: كلمة واحدة بالدور بدل الأسئلة). دوال تعدّل الحالة فقط، تعمل في الخادم وفي الوضع التجريبي. */
import { random, shuffle } from './engine';
import { spyCategories, type SpyCategory, type SpyChoice } from '../data/spyWords';

export type SpyStep = 'cards' | 'ask' | 'decide' | 'vote' | 'guess' | 'result' | 'end';
export interface SpyMatch {
  mode: 'spy' | 'impostor'; hidden: boolean; decoy: string; // hidden: اللي برا يأخذ كلمة مختلفة ولا يعرف
  step: SpyStep; players: string[]; number: number; category: SpyCategory;
  word: string; spyId: string; choices: string[]; used: string[];
  ready: string[]; order: string[]; turn: number; asked: string | null; lap: number;
  again: Record<string, boolean>; votes: Record<string, string>; voted: string[];
  guess: string | null; gained: Record<string, number>; totals: Record<string, number>; note: string;
}
export type SpyAction = { type: 'ready' | 'done' | 'skip' | 'nextRound' | 'finish' }
  | { type: 'ask' | 'vote'; target: string } | { type: 'decide'; again: boolean } | { type: 'guess'; word: string };

export const SPY_MIN = 3;
export interface SpyOptions { mode: 'spy' | 'impostor'; hidden: boolean; }
const classic: SpyOptions = { mode: 'spy', hidden: false };

/** جولة جديدة: سالفة جديدة وشخص برا جديد، والنقاط تبقى. */
export function newSpy(ids: string[], choice: SpyChoice, prev?: SpyMatch, options: SpyOptions = prev ?? classic): SpyMatch {
  const hidden = options.mode === 'impostor' && options.hidden;
  const category = choice === 'random' ? random(Object.keys(spyCategories) as SpyCategory[]) : choice;
  const words: readonly string[] = spyCategories[category].words;
  let used = prev?.used ?? [];
  let fresh = words.filter(w => !used.includes(w));
  if (!fresh.length) { used = used.filter(w => !words.includes(w)); fresh = [...words]; }
  const word = random(fresh);
  const decoy = hidden ? random(words.filter(w => w !== word)) : '';
  return {
    mode: options.mode, hidden, decoy,
    step: 'cards', players: [...ids], number: (prev?.number ?? 0) + 1, category, word, spyId: random(ids),
    choices: shuffle([word, ...shuffle(words.filter(w => w !== word && w !== decoy)).slice(0, 5)]), used: [...used, word],
    ready: [], order: shuffle([...ids]), turn: 0, asked: null, lap: 1, again: {}, votes: {}, voted: [],
    guess: null, gained: {}, totals: { ...prev?.totals }, note: '',
  };
}

function startLap(m: SpyMatch) { m.step = 'ask'; m.turn = 0; m.asked = null; m.again = {}; }
function nextAsker(m: SpyMatch) { m.asked = null; if (++m.turn >= m.order.length) m.step = 'decide'; }
/** الأغلبية تقرر، وعند التعادل جولة أسئلة ثانية. */
function resolveDecide(m: SpyMatch) {
  const answers = Object.values(m.again);
  const yes = answers.filter(Boolean).length;
  if (yes * 2 >= answers.length) { m.lap++; startLap(m); }
  else { m.step = 'vote'; m.votes = {}; m.voted = []; }
}
function score(m: SpyMatch) {
  const gained: Record<string, number> = {};
  for (const [voter, target] of Object.entries(m.votes)) if (voter !== m.spyId && target === m.spyId) gained[voter] = 1;
  const against = Object.values(m.votes).filter(t => t === m.spyId).length;
  const spy = (against === 0 ? 2 : 0) + (m.guess === m.word ? 1 : 0);
  if (spy) gained[m.spyId] = spy;
  for (const [id, n] of Object.entries(gained)) m.totals[id] = (m.totals[id] ?? 0) + n;
  m.gained = gained; m.step = 'result';
}
/** ينتقل للمرحلة التالية عندما يكتمل الجميع. */
function settle(m: SpyMatch) {
  const all = (has: (id: string) => boolean) => m.players.every(has);
  if (m.step === 'cards' && all(id => m.ready.includes(id))) startLap(m);
  else if (m.step === 'decide' && all(id => id in m.again)) resolveDecide(m);
  else if (m.step === 'vote' && all(id => id in m.votes)) m.step = 'guess';
}

export function applySpy(m: SpyMatch, actor: string, a: SpyAction, host: boolean, choice: SpyChoice) {
  if (host && a.type === 'finish') { if (m.step === 'result') m.step = 'end'; return; }
  if (host && a.type === 'nextRound') {
    if (m.step === 'result' && m.players.length >= SPY_MIN) Object.assign(m, newSpy(m.players, choice, m));
    return;
  }
  if (host && a.type === 'skip') { // لاعب تأخر أو انقطع
    if (m.step === 'cards') startLap(m);
    else if (m.step === 'ask') nextAsker(m);
    else if (m.step === 'decide') resolveDecide(m);
    else if (m.step === 'vote') m.step = 'guess';
    else if (m.step === 'guess') score(m);
    return;
  }
  if (!m.players.includes(actor)) return;
  if (m.step === 'cards' && a.type === 'ready') { if (!m.ready.includes(actor)) m.ready.push(actor); }
  else if (m.step === 'ask' && a.type === 'ask') {
    if (m.mode === 'spy' && m.order[m.turn] === actor && !m.asked && a.target !== actor && m.players.includes(a.target)) m.asked = a.target;
  } else if (m.step === 'ask' && a.type === 'done') {
    const finished = m.mode === 'impostor' ? actor === m.order[m.turn] : !!m.asked && (actor === m.order[m.turn] || actor === m.asked);
    if (finished) nextAsker(m);
  } else if (m.step === 'decide' && a.type === 'decide') m.again[actor] = !!a.again;
  else if (m.step === 'vote' && a.type === 'vote') {
    if (a.target !== actor && m.players.includes(a.target)) { m.votes[actor] = a.target; if (!m.voted.includes(actor)) m.voted.push(actor); }
  } else if (m.step === 'guess' && a.type === 'guess') {
    if (actor === m.spyId && m.choices.includes(a.word)) { m.guess = a.word; score(m); }
    return;
  }
  settle(m);
}

/** لاعب غادر أثناء اللعب. */
export function dropSpy(m: SpyMatch, id: string) {
  if (!m.players.includes(id) || m.step === 'end') return;
  const asker = m.order[m.turn];
  m.players = m.players.filter(p => p !== id);
  const at = m.order.indexOf(id);
  m.order = m.order.filter(p => p !== id);
  if (at >= 0 && at < m.turn) m.turn--;
  delete m.again[id]; delete m.votes[id];
  m.ready = m.ready.filter(p => p !== id); m.voted = m.voted.filter(p => p !== id);
  for (const [v, t] of Object.entries(m.votes)) if (t === id && id !== m.spyId) { delete m.votes[v]; m.voted = m.voted.filter(p => p !== v); }
  if (m.step === 'result') return;
  if (id === m.spyId || m.players.length < SPY_MIN) {
    m.note = id === m.spyId ? 'اللي برا السالفة غادر، فألغيت الجولة بدون نقاط.' : 'اللاعبون أقل من ثلاثة، فألغيت الجولة.';
    m.gained = {}; m.votes = {}; m.step = 'result'; return;
  }
  if (m.step === 'ask') {
    if (asker === id) { m.asked = null; if (m.turn >= m.order.length) m.step = 'decide'; }
    else if (m.asked === id) m.asked = null;
  }
  settle(m);
}

/** ما يحق للاعب رؤيته: لا الكلمة لمن هو برا، ولا هويته للباقين، ولا الأصوات قبل اكتمالها. */
export function spyView(m: SpyMatch, me: string): SpyMatch {
  const open = m.step === 'result' || m.step === 'end';
  const revealed = open || m.step === 'guess';
  const iAmSpy = m.spyId === me;
  // في وضع الكلمة المختلفة يرى اللي برا ما يشبه غيره تماماً
  return {
    ...m, used: [], decoy: open ? m.decoy : '',
    spyId: revealed || (iAmSpy && !m.hidden) ? m.spyId : '',
    word: open || !iAmSpy ? m.word : m.hidden && !revealed ? m.decoy : '',
    choices: open || m.step === 'guess' ? m.choices : [],
    votes: revealed ? m.votes : me in m.votes ? { [me]: m.votes[me] } : {},
  };
}
