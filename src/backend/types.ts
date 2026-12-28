import type { Member } from '../data/members';
import type { RoleSettings } from '../game/balance';
import type { Match } from '../game/match';
import type { Announcement } from '../data/announcements';
import type { SpyMatch } from '../game/spy';
import type { SpyChoice } from '../data/spyWords';
import type { StandMatch, StandSettings } from '../game/stand';
import type { GameId } from '../data/games';

export type AccountStatus = 'pending' | 'active' | 'banned';
export interface Account { memberId: string; status: AccountStatus; admin: boolean; mustChange: boolean; sessionId: string | null; lastSeen: number; }
export interface Room { code: string; game: GameId; hostId: string; max: number; playerIds: string[]; settings: RoleSettings; createdAt: number; match?: Match; spy?: SpyMatch; category?: SpyChoice; decoy?: boolean; stand?: StandMatch; standSettings?: StandSettings; }
export interface LogEntry { at: number; text: string; }
export interface Db { members: Member[]; accounts: Account[]; rooms: Room[]; log: LogEntry[]; announcements: Announcement[]; stats?: Record<string, { played: number; wins: number; survived: number }>; }
export interface Session { memberId: string; sessionId: string; }
