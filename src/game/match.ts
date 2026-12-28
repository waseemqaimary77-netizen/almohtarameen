/** حالة المباراة المشتركة. دوال تعدّل الحالة فقط، لتنتقل كما هي إلى الخادم في المرحلة الثانية. */
import { countVotes, deal, isMafia, killer, random, resolveNight, shuffle, winner, type Night, type Player, type Role, type Winner } from './engine';
import type { Announcement, Category } from '../data/announcements';

export type Step = 'cards' | 'mafia' | 'doctor' | 'detective' | 'sniper' | 'result' | 'talk' | 'vote' | 'defense' | 'votes' | 'end';
export interface Match {
  players: Player[]; step: Step; round: number; night: Night & { suggestion?: string; checkedMafia?: boolean };
  ready: string[]; deadline: number; lastSave?: string; shotUsed: boolean;
  report: string[]; order: string[]; turn: number; votes: Record<string, string | null>;
  queue: string[]; defended: string[]; revising: boolean; muted: boolean;
  tally: [string | null, number][]; verdict: string; result?: Winner;
  stats: { victims: number; saves: number; right: number };
  say: { text: string; at: number } | null; said: string[]; nextSay: number;
}
export type Action = { type: 'ready' } | { type: 'suggest' | 'victim' | 'silence' | 'save' | 'check' | 'shot'; target: string }
  | { type: 'hold' | 'next' } | { type: 'vote'; target: string | null };

const NIGHT_LIMIT = 60_000;
const find = (m: Match, id?: string) => m.players.find(p => p.id === id);
const living = (m: Match, id?: string) => !!find(m, id)?.alive;
const holder = (m: Match, r: Role) => m.players.find(p => p.alive && p.role === r);

export function announce(m: Match, pool: Announcement[], cat: Category) {
  const all = pool.filter(a => a.cat === cat);
  if (!all.length) return;
  let fresh = all.filter(a => !m.said.includes(a.id));
  if (!fresh.length) { m.said = m.said.filter(id => !all.some(a => a.id === id)); fresh = all; }
  const a = random(fresh);
  m.said.push(a.id); m.say = { text: a.text, at: Date.now() };
}
/** تعليق على فترات غير متوقعة (12 إلى 30 ثانية). */
function chatter(m: Match, pool: Announcement[]) {
  if (Date.now() < m.nextSay) return false;
  const cat: Category | null = m.step === 'cards' ? 'start' : m.step === 'mafia' ? 'night'
    : ['doctor', 'detective', 'sniper'].includes(m.step) ? (m.night.victim ? 'chosen' : 'night')
    : m.step === 'talk' ? 'talk' : m.step === 'vote' || m.step === 'defense' ? 'vote' : null;
  m.nextSay = Date.now() + 12_000 + random([...Array(19).keys()]) * 1000;
  if (!cat) return false;
  announce(m, pool, cat);
  return true;
}

export function newMatch(ids: string[], optional: Role[]): Match {
  return { players: deal(ids, optional), step: 'cards', round: 1, night: {}, ready: [], deadline: Date.now() + 15_000, shotUsed: false,
    report: [], order: [], turn: 0, votes: {}, queue: [], defended: [], revising: false, muted: false, tally: [], verdict: '', stats: { victims: 0, saves: 0, right: 0 },
    say: null, said: [], nextSay: Date.now() + 2_000 };
}

/** مرحلة صاحبها خارج اللعبة تمر بمهلة قصيرة عشوائية حتى لا تنكشف. */
function enter(m: Match, step: Step) {
  m.step = step;
  const actor = step === 'doctor' ? holder(m, 'doctor') : step === 'detective' ? holder(m, 'detective')
    : step === 'sniper' ? (m.shotUsed ? undefined : holder(m, 'sniper')) : step === 'mafia' ? m.players.find(p => p.alive && isMafia(p.role)) : undefined;
  m.deadline = Date.now() + (actor ? NIGHT_LIMIT : 4_000 + random([0, 1000, 2000, 3000]));
}
function nextNight(m: Match, pool: Announcement[]) {
  const order: Step[] = ['mafia', 'doctor', 'detective', 'sniper'];
  const next = order.slice(order.indexOf(m.step) + 1).find(s => s === 'doctor' || m.players.some(p => p.role === s));
  if (next) return enter(m, next);
  const r = resolveNight(m.players, m.night);
  const lines: string[] = [];
  const name = (id: string) => `{${id}}`;
  if (r.saved) lines.push(`كان ${name(r.saved)} على وشك الذهاب إلى الواد، لكن أحدهم أنقذه!`);
  if (r.victimDied) lines.push(`أخذ صاحب الواد ${name(r.victimDied)} إلى الواد.`);
  r.out.filter(id => id !== r.victimDied).forEach(id => lines.push(`وخرج ${name(id)} من اللعبة.`));
  if (!lines.length) lines.push('ليلة هادئة، لم يخرج أحد.');
  if (m.night.shot) m.shotUsed = true;
  m.lastSave = m.night.save;
  m.stats.victims += r.victimDied ? 1 : 0; m.stats.saves += r.saved ? 1 : 0;
  m.players = r.players; m.report = lines; m.step = 'result'; m.deadline = 0;
  if (r.saved) announce(m, pool, 'saved'); else if (r.victimDied) announce(m, pool, 'killed');
}
function finish(m: Match, w: Winner, pool: Announcement[]) { m.result = w; m.step = 'end'; m.deadline = 0; announce(m, pool, w); }
/** التصويت علني وبالدور. */
function startVote(m: Match) {
  m.step = 'vote'; m.order = shuffle(m.players.filter(p => p.alive).map(p => p.id));
  m.turn = 0; m.votes = {}; m.defended = []; m.queue = []; m.revising = false; m.deadline = 0;
}
function nextSpeaker(m: Match) {
  do m.turn++; while (m.turn < m.order.length && !living(m, m.order[m.turn]));
  if (m.turn >= m.order.length) startVote(m);
}
/** الأصوات المحتسبة: من الأحياء، وعلى أحياء فقط. */
const ballots = (m: Match) => m.players.filter(p => p.alive).map(p => { const t = m.votes[p.id]; return t && living(m, t) ? t : null; });
function leaders(m: Match) {
  const { tally } = countVotes(ballots(m));
  return tally.filter(([, n]) => n === tally[0][1]).map(([id]) => id);
}
function nextVoter(m: Match, pool: Announcement[]) {
  do m.turn++; while (m.turn < m.order.length && !living(m, m.order[m.turn]));
  if (m.turn >= m.order.length) settle(m, pool);
}
/** من تصدّر ولم يبرّر بعد يأخذ دقيقته، ثم يُعاد فتح الأصوات للتعديل. */
function settle(m: Match, pool: Announcement[]) {
  const waiting = leaders(m).filter((id): id is string => !!id && !m.defended.includes(id));
  if (!waiting.length) return closeVote(m, pool);
  m.queue = waiting; startDefense(m);
}
function startDefense(m: Match) {
  m.step = 'defense';
  m.muted = m.night.silence === m.queue[0]; // المسكوت لا يتكلم
  m.deadline = Date.now() + (m.muted ? 5_000 : 60_000);
}
function nextDefense(m: Match, pool: Announcement[]) {
  const done = m.queue.shift();
  if (done) m.defended.push(done);
  while (m.queue.length && !living(m, m.queue[0])) m.queue.shift();
  if (m.queue.length) return startDefense(m);
  m.step = 'vote'; m.revising = true; m.deadline = 0; m.turn = -1; nextVoter(m, pool);
}
export function closeVote(m: Match, pool: Announcement[]) {
  const all = ballots(m);
  const { tally } = countVotes(all);
  const top = leaders(m);
  const out = top.length === 1 ? top[0] : null;
  m.stats.right += all.filter(t => t && isMafia(find(m, t)!.role)).length;
  const gone = find(m, out ?? undefined);
  if (gone) gone.alive = false;
  m.deadline = 0; m.tally = tally; m.verdict = gone ? `خرج {${gone.id}} بالتصويت.` : 'لا أغلبية واضحة، لم يخرج أحد.';
  if (gone?.role === 'joker') finish(m, 'joker', pool); else m.step = 'votes';
}
function mafiaDone(m: Match) {
  const needVictim = !!killer(m.players), needSilence = !!holder(m, 'silencer');
  return (!needVictim || !!m.night.victim) && (!needSilence || !!m.night.silence);
}

export function apply(m: Match, me: string, a: Action, pool: Announcement[], opts: { selfHeal: boolean; host: boolean }) {
  const p = find(m, me);
  const target = 'target' in a ? a.target : null;
  if (a.type === 'next') {
    if (m.step === 'talk' && (m.order[m.turn] === me || opts.host)) nextSpeaker(m);
    else if (m.step === 'detective' && p?.role === 'detective' && m.night.checked) nextNight(m, pool);
    else if (opts.host && m.step === 'result') {
      const w = winner(m.players);
      if (w) finish(m, w, pool);
      else {
        m.order = shuffle(m.players.filter(x => x.alive && x.id !== m.night.silence).map(x => x.id));
        m.turn = 0; m.step = 'talk'; if (!m.order.length) startVote(m);
      }
    } else if (m.step === 'vote' && opts.host) nextVoter(m, pool); // تخطي دور من انقطع
    else if (m.step === 'defense' && (m.queue[0] === me || opts.host)) nextDefense(m, pool);
    else if (opts.host && m.step === 'votes') {
      const w = winner(m.players);
      if (w) finish(m, w, pool); else { m.round++; m.night = {}; enter(m, 'mafia'); }
    }
    return;
  }
  if (!p?.alive) return;
  if (a.type === 'ready' && m.step === 'cards') {
    if (!m.ready.includes(me)) m.ready.push(me);
    if (m.players.every(x => m.ready.includes(x.id))) enter(m, 'mafia');
  } else if (a.type === 'vote' && m.step === 'vote') {
    if (m.order[m.turn] !== me || (target && (!living(m, target) || target === me))) return;
    m.votes[me] = target;
    nextVoter(m, pool);
  } else if (m.step === 'mafia' && isMafia(p.role)) {
    if (!living(m, target ?? undefined)) return;
    if (a.type === 'suggest' && p.role === 'spy') m.night.suggestion = target!;
    if (a.type === 'victim' && killer(m.players)?.id === me && !isMafia(find(m, target!)!.role)) m.night.victim ??= target!;
    if (a.type === 'silence' && p.role === 'silencer') m.night.silence ??= target!;
    if (mafiaDone(m)) nextNight(m, pool);
  } else if (m.step === 'doctor' && p.role === 'doctor' && a.type === 'save') {
    if (!living(m, a.target) || a.target === m.lastSave || (!opts.selfHeal && a.target === me)) return;
    m.night.save = a.target; nextNight(m, pool);
  } else if (m.step === 'detective' && p.role === 'detective' && a.type === 'check') {
    if (living(m, a.target) && a.target !== me) m.night.checked ??= a.target;
  } else if (m.step === 'sniper' && p.role === 'sniper' && !m.shotUsed) {
    if (a.type === 'shot' && living(m, a.target) && a.target !== me) { m.night.shot = a.target; nextNight(m, pool); }
    else if (a.type === 'hold') nextNight(m, pool);
  }
}

/** يستدعيها أي جهاز دورياً؛ ترجع true إذا تغيّر شيء. */
export function needsTick(m: Match) { return m.step !== 'end' && ((m.deadline > 0 && Date.now() >= m.deadline) || Date.now() >= m.nextSay); }
export function tick(m: Match, pool: Announcement[], announcer: boolean) {
  if (m.deadline > 0 && Date.now() >= m.deadline) {
    if (m.step === 'cards') enter(m, 'mafia'); else if (m.step === 'defense') nextDefense(m, pool); else nextNight(m, pool);
  }
  if (announcer) chatter(m, pool); else m.nextSay = Date.now() + 5000;
}
export function dropPlayer(m: Match, id: string, pool: Announcement[]) {
  const p = find(m, id);
  if (!p?.alive || m.step === 'end') return;
  p.alive = false;
  const w = winner(m.players);
  if (w) return finish(m, w, pool);
  if (m.step === 'cards' && m.players.every(x => !x.alive || m.ready.includes(x.id))) enter(m, 'mafia');
  if (m.step === 'talk' && m.order[m.turn] === id) nextSpeaker(m);
  if (m.step === 'vote' && m.order[m.turn] === id) nextVoter(m, pool);
  if (m.step === 'defense' && m.queue[0] === id) nextDefense(m, pool);
}
