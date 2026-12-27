/** قواعد المباراة كدوال صافية. في المرحلة الثالثة تنتقل إلى الخادم. */
export type Role = 'sheikh' | 'doctor' | 'silencer' | 'spy' | 'joker' | 'detective' | 'sniper' | 'citizen';
export interface Player { id: string; role: Role; alive: boolean; }
export interface Night { victim?: string; save?: string; silence?: string; shot?: string; checked?: string; }
export type Winner = 'citizens' | 'mafia' | 'joker';

export const isMafia = (r: Role) => r === 'sheikh' || r === 'spy' || r === 'silencer';
export const random = <T,>(a: T[]) => a[crypto.getRandomValues(new Uint32Array(1))[0] % a.length];
export function shuffle<T>(a: T[]) {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}
export function deal(ids: string[], optional: Role[]): Player[] {
  const deck: Role[] = ['sheikh', 'doctor', ...optional];
  while (deck.length < ids.length) deck.push('citizen');
  const roles = shuffle(deck);
  return ids.map((id, i) => ({ id, role: roles[i], alive: true }));
}
/** من يقرر القتل: الشيخ، ثم الجاسوس، ثم المسكّت. */
export const killer = (p: Player[]) => p.find(x => x.alive && x.role === 'sheikh') ?? p.find(x => x.alive && x.role === 'spy') ?? p.find(x => x.alive && x.role === 'silencer');

export function resolveNight(players: Player[], n: Night) {
  const next = players.map(p => ({ ...p }));
  const out: string[] = [];
  const kill = (id: string) => { const p = next.find(x => x.id === id)!; if (p.alive) { p.alive = false; out.push(id); } };
  const saved = n.victim && n.victim === n.save ? n.victim : undefined;
  if (n.victim && !saved) kill(n.victim);
  if (n.shot) {
    const sniper = players.find(p => p.role === 'sniper')!;
    const target = players.find(p => p.id === n.shot)!;
    kill(isMafia(target.role) ? target.id : sniper.id);
  }
  return { players: next, out, saved, victimDied: n.victim && !saved ? n.victim : undefined };
}
/** null يعني تخطي. التعادل أو تصدّر التخطي لا يُخرج أحداً. */
export function countVotes(votes: (string | null)[]) {
  const tally = new Map<string | null, number>();
  votes.forEach(v => tally.set(v, (tally.get(v) ?? 0) + 1));
  const sorted = [...tally].sort((a, b) => b[1] - a[1]);
  const top = sorted.length && (sorted.length === 1 || sorted[0][1] > sorted[1][1]) ? sorted[0][0] : null;
  return { tally: sorted, out: top };
}
export function winner(p: Player[]): Winner | null {
  const mafia = p.filter(x => x.alive && isMafia(x.role)).length;
  const citizens = p.filter(x => x.alive && !isMafia(x.role) && x.role !== 'joker').length;
  if (!mafia) return 'citizens';
  return mafia >= citizens ? 'mafia' : null;
}
