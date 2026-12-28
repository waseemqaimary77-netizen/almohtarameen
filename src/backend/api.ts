/** عميل الخادم: كل عملية تمر بدالة api في Supabase، والحالة تُجلب دورياً. */
import { useSyncExternalStore } from 'react';
import { SUPABASE_KEY, SUPABASE_URL } from '../config';
import type { Member } from '../data/members';
import type { Announcement } from '../data/announcements';
import type { RoleSettings } from '../game/balance';
import type { Action } from '../game/match';
import type { StandAction, StandSettings } from '../game/stand';
import type { SpyAction } from '../game/spy';
import type { SpyChoice } from '../data/spyWords';
import type { GameId } from '../data/games';
import type { Db, Session } from './types';

type View = Db & { loaded: boolean; error: string };
const SKEY = 'mohtarameen-session';
let db: View = { members: [], accounts: [], rooms: [], log: [], announcements: [], loaded: false, error: '' };
let session: Session | null = null;
try { session = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch { /* بلا تخزين */ }
const subs = new Set<() => void>();
const emit = () => { db = { ...db }; subs.forEach(f => f()); };
export const useDb = () => useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb); }; }, () => db);
export const getSession = () => session;
function setSession(s: Session | null) {
  session = s;
  try { if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); } catch { /* بلا تخزين */ }
}

let seq = 0, applied = 0;
async function call(op: string, args: Record<string, unknown> = {}) {
  const mine = ++seq;
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/api`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
      body: JSON.stringify({ op, args, session }), signal: AbortSignal.timeout(15000),
    });
  } catch { throw new Error('تعذر الاتصال بالخادم. تأكد من الإنترنت.'); }
  const out = await res.json().catch(() => null);
  if (!res.ok || !out?.view) throw new Error(out?.error ?? 'الخادم لا يستجيب الآن. حاول بعد قليل.');
  if (out.session !== undefined) setSession(out.session);
  if (mine > applied) {
    applied = mine;
    const skew = Date.now() - out.now; // ساعة الجهاز قد تختلف عن ساعة الخادم
    for (const r of out.view.rooms) if (r.match) {
      if (r.match.deadline) r.match.deadline += skew;
      if (r.match.say) r.match.say.at += skew;
    }
    for (const r of out.view.rooms) if (r.stand?.deadline) r.stand.deadline += skew;
    db = { ...out.view, loaded: true, error: '' };
    emit();
  }
  return out.result;
}
const quiet = (p: Promise<unknown>) => p.catch((e: Error) => { db.error = e.message; emit(); });

let polling = false;
async function poll() {
  if (!polling && !document.hidden) { polling = true; await quiet(call('state')); polling = false; }
  const mine = session && db.rooms.find(r => r.playerIds.includes(session!.memberId));
  setTimeout(poll, mine?.match || mine?.spy || mine?.stand ? 1500 : session ? 3000 : 8000);
}
void poll();
document.addEventListener('visibilitychange', () => { if (!document.hidden) void quiet(call('state')); });

export const register = (memberId: string, password: string, code: string) => call('register', { memberId, password, code });
export const login = (memberId: string, password: string) => call('login', { memberId, password });
export const logout = () => { const done = quiet(call('logout')); setSession(null); emit(); return done; };
export const changePassword = (_memberId: string, password: string) => call('changePassword', { password });

export const createRoom = (_hostId: string, max: number, game: GameId) => call('createRoom', { max, game });
export const joinRoom = (_memberId: string, code: string) => call('joinRoom', { code });
export const leaveRoom = (_memberId: string) => quiet(call('leaveRoom'));
export const updateRoom = (code: string, _actor: string, settings: RoleSettings) => quiet(call('updateRoom', { code, settings }));
export const startMatch = (code: string, _actor: string) => call('startMatch', { code });
export const toLobby = (code: string, _actor: string) => quiet(call('toLobby', { code }));
export const act = (code: string, _actor: string, action: Action) => quiet(call('act', { code, action }));

export const actSpy = (code: string, action: SpyAction) => quiet(call('act', { code, action }));
export const setCategory = (code: string, category: SpyChoice) => quiet(call('setCategory', { code, category }));
export const setDecoy = (code: string, on: boolean) => quiet(call('setDecoy', { code, on }));

export const actStand = (code: string, action: StandAction) => quiet(call('act', { code, action }));
export const setStand = (code: string, settings: StandSettings) => quiet(call('setStand', { code, settings }));

export const approve = (id: string) => call('approve', { id });
export const ban = (id: string) => call('ban', { id });
export const unban = (id: string) => call('unban', { id });
export const revoke = (id: string) => call('revoke', { id });
export const transfer = (from: string, to: string) => call('transfer', { from, to });
export const resetPassword = (id: string) => call('resetPassword', { id }) as Promise<string>;
export const saveMember = (member: Member) => call('saveMember', { member });
export const removeMember = (id: string) => call('removeMember', { id });
export const endRoom = (code: string) => call('endRoom', { code });
export const saveAnnouncement = (line: Announcement) => call('saveAnnouncement', { line });
export const removeAnnouncement = (id: string) => call('removeAnnouncement', { id });
