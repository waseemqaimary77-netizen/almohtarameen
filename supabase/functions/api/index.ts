/** الخادم الوحيد الذي يقرأ البيانات ويغيّرها. يرسل لكل لاعب ما يحق له رؤيته فقط. */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { seedMembers, type Member } from '../../../src/data/members.ts';
import { categories, seedAnnouncements, type Announcement } from '../../../src/data/announcements.ts';
import { checkBalance, defaultSettings, optionalRoles } from '../../../src/game/balance.ts';
import { isMafia } from '../../../src/game/engine.ts';
import { apply, dropPlayer, needsTick, newMatch, tick, type Action, type Match } from '../../../src/game/match.ts';
import { applySpy, dropSpy, newSpy, spyView, SPY_MIN, type SpyAction } from '../../../src/game/spy.ts';
import { spyCategories } from '../../../src/data/spyWords.ts';
import { applyStand, cleanSettings, dropStand, newStand, standNeedsTick, standView, tickStand, STAND_MIN, type StandAction } from '../../../src/game/stand.ts';
import type { Account, LogEntry, Room, Session } from '../../../src/backend/types.ts';

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void };

interface Stored extends Account { hash: string; salt: string; sessionHash: string | null; fails: number; lockedUntil: number; }
interface State { members: Member[]; accounts: Stored[]; rooms: (Room & { saved?: boolean })[]; log: LogEntry[]; announcements: Announcement[]; history: unknown[]; }

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, apikey, authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
class Refuse extends Error {}

const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b as ArrayBuffer), x => x.toString(16).padStart(2, '0')).join('');
const uid = (n = 16) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (t: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
async function pbkdf2(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150_000 }, key, 256));
}
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const password = (v: unknown) => { if (typeof v !== 'string' || v.length < 8 || v.length > 200) throw new Refuse('كلمة المرور 8 خانات على الأقل.'); return v; };

async function load(): Promise<{ state: State; version: number }> {
  const { data, error } = await sb.from('app_state').select('data, version').eq('id', 1).maybeSingle();
  if (error) throw error;
  if (data) return { state: data.data as State, version: data.version };
  const state: State = { members: seedMembers, accounts: [], rooms: [], log: [], announcements: seedAnnouncements, history: [] };
  await sb.from('app_state').upsert({ id: 1, version: 0, data: state }, { onConflict: 'id', ignoreDuplicates: true });
  return load();
}
/** قفل تفاؤلي: إن سبقنا طلب آخر نعيد التطبيق على النسخة الأحدث. يمنع حجز الشخصية مرتين. */
async function mutate<T>(fn: (s: State) => T): Promise<{ state: State; result: T }> {
  for (let i = 0; i < 15; i++) {
    const { state, version } = await load();
    const result = fn(state);
    const { data, error } = await sb.from('app_state').update({ data: state, version: version + 1 }).eq('id', 1).eq('version', version).select('version');
    if (error) throw error;
    if (data.length) return { state, result };
    await new Promise(r => setTimeout(r, 20 + Math.random() * 80));
  }
  throw new Refuse('الخادم مزدحم، أعد المحاولة.');
}

const account = (s: State, id: string) => s.accounts.find(a => a.memberId === id);
const need = (s: State, id: string) => { const a = account(s, id); if (!a) throw new Refuse('لا يوجد حساب لهذا العضو.'); return a; };
const nameOf = (s: State, id: string) => s.members.find(m => m.id === id)?.name ?? id;
function leave(s: State, id: string) {
  s.rooms.forEach(r => {
    if (!r.playerIds.includes(id)) return;
    if (r.match) dropPlayer(r.match, id, s.announcements);
    if (r.spy) dropSpy(r.spy, id);
    if (r.stand) dropStand(r.stand, id);
    r.playerIds = r.playerIds.filter(p => p !== id);
    if (r.hostId === id) r.hostId = r.playerIds[0] ?? '';
  });
  s.rooms = s.rooms.filter(r => r.playerIds.length);
}
function record(s: State) {
  for (const r of s.rooms) {
    if (r.match?.result && !r.saved) {
      s.history.unshift({ at: Date.now(), winner: r.match.result, rounds: r.match.round, players: r.match.players });
      s.history.length = Math.min(s.history.length, 100); r.saved = true;
    }
  }
}
/** يتحقق من الجلسة، فلكل حساب جلسة واحدة فقط. */
function who(s: State, session: Session | null, hashed: string) {
  const a = session && account(s, session.memberId);
  return a && a.sessionHash === hashed && a.status !== 'banned' ? a : null;
}

function matchView(m: Match, me: string) {
  const mine = m.players.find(p => p.id === me);
  const end = m.step === 'end';
  const mafia = !!mine && isMafia(mine.role);
  const night: Match['night'] = {};
  if (mafia) Object.assign(night, { victim: m.night.victim, silence: m.night.silence, suggestion: m.night.suggestion });
  if (m.night.silence === me) night.silence = me;
  if (mine?.role === 'detective' && m.night.checked) {
    night.checked = m.night.checked;
    night.checkedMafia = isMafia(m.players.find(p => p.id === m.night.checked)!.role);
  }
  return {
    ...m, night,
    players: m.players.map(p => end || p.id === me || (mafia && isMafia(p.role)) ? p : { ...p, role: 'citizen' }),
    lastSave: mine?.role === 'doctor' ? m.lastSave : undefined,
    shotUsed: mine?.role === 'sniper' ? m.shotUsed : false,
    stats: end ? m.stats : { victims: 0, saves: 0, right: 0 },
    said: [], nextSay: 0,
  };
}
function stats(s: State) {
  const out: Record<string, { played: number; wins: number; survived: number }> = {};
  for (const g of s.history as { winner: string; players: Match['players'] }[]) {
    for (const p of g.players) {
      const x = out[p.id] ??= { played: 0, wins: 0, survived: 0 };
      const side = p.role === 'joker' ? 'joker' : isMafia(p.role) ? 'mafia' : 'citizens';
      x.played++; if (side === g.winner) x.wins++; if (p.alive) x.survived++;
    }
  }
  return out;
}
function view(s: State, me: Stored | null, token: string, seen: Map<string, number>) {
  const active = !!me && me.status === 'active' && !me.mustChange;
  return {
    members: s.members,
    stats: active ? stats(s) : {},
    accounts: s.accounts.map(a => ({
      memberId: a.memberId, status: a.status, admin: a.memberId === me?.memberId || me?.admin ? a.admin : false,
      mustChange: a === me ? a.mustChange : false, sessionId: a === me ? token : null, lastSeen: seen.get(a.memberId) ?? 0,
    })),
    rooms: !active ? [] : s.rooms.filter(r => r.playerIds.includes(me!.memberId) || me!.admin).map(r => {
      const inside = r.playerIds.includes(me!.memberId);
      return { ...r, match: r.match && inside ? matchView(r.match, me!.memberId) : undefined, spy: r.spy && inside ? spyView(r.spy, me!.memberId) : undefined, stand: r.stand && inside ? standView(r.stand, me!.memberId) : undefined };
    }),
    log: active && me!.admin ? s.log : [],
    announcements: active && me!.admin ? s.announcements : [],
  };
}

type Args = Record<string, any>;
const adminOps: Record<string, (s: State, a: Args, extra: Args) => string> = {
  approve: (s, a) => { need(s, a.id).status = 'active'; return `الموافقة على حساب ${nameOf(s, a.id)}`; },
  ban: (s, a) => { const x = need(s, a.id); if (x.admin) throw new Refuse('لا يمكن حظر المشرف.'); x.status = 'banned'; x.sessionHash = null; leave(s, a.id); return `حظر ${nameOf(s, a.id)}`; },
  unban: (s, a) => { const x = need(s, a.id); x.status = 'active'; x.fails = 0; x.lockedUntil = 0; return `فك حظر ${nameOf(s, a.id)}`; },
  revoke: (s, a) => { if (need(s, a.id).admin) throw new Refuse('لا يمكن سحب شخصية المشرف.'); s.accounts = s.accounts.filter(x => x.memberId !== a.id); leave(s, a.id); return `سحب شخصية ${nameOf(s, a.id)}`; },
  transfer: (s, a) => {
    const x = need(s, a.from);
    if (x.admin || a.to === 'waseem') throw new Refuse('حساب المشرف لا يُنقل.');
    if (!s.members.some(m => m.id === a.to) || account(s, a.to)) throw new Refuse('الشخصية الهدف غير متاحة.');
    leave(s, a.from); x.memberId = a.to; x.sessionHash = null;
    return `نقل الحساب من ${nameOf(s, a.from)} إلى ${nameOf(s, a.to)}`;
  },
  resetPassword: (s, a, e) => {
    const x = need(s, a.id); if (x.admin) throw new Refuse('لا يمكن تنفيذ هذا على حساب المشرف.');
    Object.assign(x, { salt: e.salt, hash: e.hash, mustChange: true, sessionHash: null, fails: 0, lockedUntil: 0 });
    return `إعادة تعيين كلمة مرور ${nameOf(s, a.id)}`;
  },
  saveMember: (s, a) => {
    const m = { id: str(a.member?.id, 40), name: str(a.member?.name, 60).trim(), title: str(a.member?.title, 60), bio: str(a.member?.bio, 200) };
    if (!m.name) throw new Refuse('الاسم مطلوب.');
    const i = s.members.findIndex(x => x.id === m.id);
    if (i < 0) s.members.push({ ...m, id: uid(4) }); else s.members[i] = m;
    return `${i < 0 ? 'إضافة' : 'تعديل'} العضو ${m.name}`;
  },
  removeMember: (s, a) => {
    if (a.id === 'waseem' || account(s, a.id)?.admin) throw new Refuse('لا يمكن إزالة المشرف.');
    const name = nameOf(s, a.id);
    leave(s, a.id); s.accounts = s.accounts.filter(x => x.memberId !== a.id); s.members = s.members.filter(m => m.id !== a.id);
    return `إزالة العضو ${name}`;
  },
  endRoom: (s, a) => { s.rooms = s.rooms.filter(r => r.code !== a.code); return `إنهاء الغرفة ${str(a.code, 10)}`; },
  saveAnnouncement: (s, a) => {
    const line = { id: str(a.line?.id, 40), cat: a.line?.cat, text: str(a.line?.text, 300).trim() } as Announcement;
    if (!line.text || !(line.cat in categories)) throw new Refuse('اكتب نص التعليق.');
    const i = s.announcements.findIndex(x => x.id === line.id);
    if (i < 0) s.announcements.push({ ...line, id: uid(4) }); else s.announcements[i] = line;
    return `${i < 0 ? 'إضافة' : 'تعديل'} تعليق للمذيع`;
  },
  removeAnnouncement: (s, a) => { s.announcements = s.announcements.filter(x => x.id !== a.id); return 'حذف تعليق للمذيع'; },
};

function roomOp(s: State, me: string, op: string, a: Args) {
  const room = s.rooms.find(r => r.code === str(a.code, 10).trim().toUpperCase());
  if (op === 'leaveRoom') return leave(s, me);
  if (op === 'createRoom') {
    const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let code: string;
    do code = Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ABC[b % ABC.length]).join('');
    while (s.rooms.some(r => r.code === code));
    leave(s, me);
    const game = a.game === 'spy' || a.game === 'impostor' || a.game === 'stand' ? a.game : 'mafia';
    const max = Math.max(game === 'mafia' ? 5 : SPY_MIN, Math.min(s.members.length, Math.floor(Number(a.max)) || s.members.length));
    s.rooms.push({ code, game, hostId: me, max, playerIds: [me], settings: defaultSettings, createdAt: Date.now() });
    return code;
  }
  if (!room) throw new Refuse('لا توجد غرفة بهذا الرمز.');
  if (op === 'joinRoom') {
    if (room.playerIds.includes(me)) return room.code;
    if ((room.match && room.match.step !== 'end') || (room.spy && room.spy.step !== 'end') || (room.stand && room.stand.step !== 'end')) throw new Refuse('المباراة بدأت. انتظر حتى تنتهي.');
    if (room.playerIds.length >= room.max) throw new Refuse('الغرفة ممتلئة.');
    leave(s, me); s.rooms.find(r => r.code === room.code)!.playerIds.push(me);
    return room.code;
  }
  if (!room.playerIds.includes(me)) throw new Refuse('لست في هذه الغرفة.');
  if (op === 'act') {
    const action = a.action as Action;
    if (room.stand) { if (a.action) applyStand(room.stand, me, a.action as StandAction, room.hostId === me); return; }
    if (room.spy) { if (a.action) applySpy(room.spy, me, a.action as SpyAction, room.hostId === me, room.category ?? 'random'); return; }
    if (room.match && action) apply(room.match, me, action, s.announcements, { selfHeal: room.settings.doctorSelfHeal, host: room.hostId === me });
    return;
  }
  if (room.hostId !== me) throw new Refuse('هذه العملية للمضيف فقط.');
  const running = (room.match && room.match.step !== 'end') || (room.spy && room.spy.step !== 'end') || (room.stand && room.stand.step !== 'end');
  if (op === 'updateRoom') {
    if (running) return;
    room.settings = Object.fromEntries(Object.entries(defaultSettings).map(([k, d]) => [k, typeof a.settings?.[k] === 'boolean' ? a.settings[k] : d])) as unknown as Room['settings'];
  } else if (op === 'setCategory') {
    if (!running) room.category = Object.hasOwn(spyCategories, a.category) ? a.category : 'random';
  } else if (op === 'setDecoy') {
    if (!running) room.decoy = a.on === true;
  } else if (op === 'setStand') {
    if (!running) room.standSettings = cleanSettings(a.settings);
  } else if (op === 'startMatch') {
    if (running) return;
    if (room.game === 'stand') {
      if (room.playerIds.length < STAND_MIN) throw new Refuse('تحتاج اللعبة 3 لاعبين على الأقل.');
      room.stand = newStand(room.playerIds, cleanSettings(room.standSettings), room.stand?.used); return;
    }
    if (room.game !== 'mafia') {
      if (room.playerIds.length < SPY_MIN) throw new Refuse('تحتاج اللعبة 3 لاعبين على الأقل.');
      room.spy = newSpy(room.playerIds, room.category ?? 'random', undefined, { mode: room.game, hidden: !!room.decoy }); return;
    }
    const problem = checkBalance(room.playerIds.length, room.settings).errors[0];
    if (problem) throw new Refuse(problem);
    room.match = newMatch(room.playerIds, optionalRoles.filter(o => room.settings[o.key]).map(o => o.key)); room.saved = false;
  } else if (op === 'toLobby') {
    if (!running) { delete room.match; delete room.spy; delete room.stand; }
  } else throw new Refuse('عملية غير معروفة.');
}

async function handle(op: string, a: Args, session: Session | null) {
  const hashed = session ? await sha(str(session.sessionId, 100)) : '';
  let result: unknown, newSession: Session | null | undefined, state: State;

  if (op === 'register') {
    const id = str(a.memberId, 40), salt = uid(), hash = await pbkdf2(password(a.password), salt), token = uid(32), tokenHash = await sha(token);
    let admin = false;
    if (id === 'waseem') {
      const { data } = await sb.from('app_config').select('value').eq('key', 'admin_code_hash').single();
      if (data?.value !== await sha(str(a.code, 80).trim().toUpperCase())) throw new Refuse('رمز المشرف غير صحيح.');
      admin = true;
    }
    state = (await mutate(s => {
      if (!s.members.some(m => m.id === id)) throw new Refuse('هذا العضو غير موجود.');
      if (account(s, id)) throw new Refuse('هذه الشخصية محجوزة. إن كانت لك فتواصل مع وسيم.');
      s.accounts.push({ memberId: id, hash, salt, admin, status: admin ? 'active' : 'pending', mustChange: false, sessionId: null, sessionHash: tokenHash, lastSeen: 0, fails: 0, lockedUntil: 0 });
    })).state;
    session = newSession = { memberId: id, sessionId: token };
  } else if (op === 'login') {
    const id = str(a.memberId, 40);
    const found = account((await load()).state, id);
    if (!found) throw new Refuse('لا يوجد حساب لهذه الشخصية.');
    if (found.lockedUntil > Date.now()) throw new Refuse('محاولات كثيرة. جرّب بعد خمس دقائق.');
    const ok = found.hash === await pbkdf2(str(a.password), found.salt);
    const token = uid(32), tokenHash = await sha(token);
    const done = await mutate(s => {
      const x = need(s, id);
      if (!ok) { x.fails++; if (x.fails >= 8) { x.fails = 0; x.lockedUntil = Date.now() + 300_000; } return 'كلمة المرور غير صحيحة.'; }
      if (x.status === 'banned') return 'هذا الحساب محظور. تواصل مع المشرف.';
      x.sessionHash = tokenHash; x.fails = 0;
      return '';
    });
    if (done.result) throw new Refuse(done.result);
    state = done.state; session = newSession = { memberId: id, sessionId: token };
  } else {
    state = (await load()).state;
    const me = who(state, session, hashed);
    if (op !== 'state') {
      if (!me) throw new Refuse('انتهت جلستك. سجّل الدخول من جديد.');
      if (op === 'logout') {
        state = (await mutate(s => { const x = who(s, session, hashed); if (x) x.sessionHash = null; })).state;
        session = newSession = null;
      } else if (op === 'changePassword') {
        const salt = uid(), hash = await pbkdf2(password(a.password), salt);
        state = (await mutate(s => { const x = who(s, session, hashed); if (x) Object.assign(x, { salt, hash, mustChange: false }); })).state;
      } else {
        if (me.status !== 'active' || me.mustChange) throw new Refuse('حسابك غير مفعّل بعد.');
        if (Object.hasOwn(adminOps, op)) {
          const extra: Args = {};
          if (op === 'resetPassword') { result = uid(5); extra.salt = uid(); extra.hash = await pbkdf2(result as string, extra.salt); }
          state = (await mutate(s => {
            if (!who(s, session, hashed)?.admin) throw new Refuse('هذه العملية للمشرف فقط.');
            s.log.unshift({ at: Date.now(), text: adminOps[op](s, a, extra) });
            s.log.length = Math.min(s.log.length, 300); record(s);
          })).state;
        } else {
          const done = await mutate(s => {
            const x = who(s, session, hashed); if (!x) throw new Refuse('انتهت جلستك.');
            const r = roomOp(s, x.memberId, op, a); record(s); return r;
          });
          state = done.state; result = done.result;
        }
      }
    }
  }

  const me = who(state, session, session ? await sha(session.sessionId) : '');
  if (me) await sb.from('presence').upsert({ member_id: me.memberId, last_seen: new Date().toISOString() });
  const { data: rows } = await sb.from('presence').select('member_id, last_seen');
  const seen = new Map((rows ?? []).map(r => [r.member_id as string, Date.parse(r.last_seen)]));
  if (me) {
    // مؤقتات المباراة ونقل الاستضافة إذا انقطع المضيف
    const online = (id: string) => Date.now() - (seen.get(id) ?? 0) < 45_000;
    const stale = (s: State) => s.rooms.find(r => r.playerIds.includes(me.memberId) && ((r.match && needsTick(r.match)) || (r.stand && standNeedsTick(r.stand)) || !online(r.hostId)));
    if (stale(state)) {
      state = (await mutate(s => {
        const r = stale(s); if (!r) return;
        if (!online(r.hostId)) r.hostId = me.memberId;
        if (r.match && needsTick(r.match)) tick(r.match, s.announcements, r.settings.announcer ?? true);
        if (r.stand) tickStand(r.stand);
        record(s);
      })).state;
    }
  }
  const fresh = who(state, session, session ? await sha(session.sessionId) : '');
  return { view: view(state, fresh, session?.sessionId ?? '', seen), result, session: newSession, now: Date.now() };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'غير مسموح.' }, 405);
  try {
    const body = await req.json();
    return json(await handle(str(body.op, 40), body.args ?? {}, body.session ?? null));
  } catch (e) {
    if (e instanceof Refuse) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: 'حدث خطأ في الخادم.' }, 500);
  }
});
