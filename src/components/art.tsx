import type { Member } from '../data/members';
import type { Role } from '../game/engine';
import logo from '../assets/mark.jpg';

export const Logo = ({ size = 120 }: { size?: number }) => <img className="logo" src={logo} width={size * 1.5} height={size} alt="شعار الواد" />;

/** صورة رمزية: أول حرف من الاسم، بلون ثابت لكل عضو. */
export const Avatar = ({ member, size = 48 }: { member: Member; size?: number }) => {
  const tones = ['#3d4a2c', '#5a3a2a', '#2c4447', '#4a3550', '#5a4a22', '#2f3f5c'];
  const tone = tones[[...member.id].reduce((n, c) => n + c.charCodeAt(0), 0) % tones.length];
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.44, background: `linear-gradient(160deg, ${tone}, #12140f)` }} aria-hidden="true">{member.name.trim()[0]}</span>;
};

const paths = {
  mafia: 'M6 30h36M11 30l4-18q9-6 18 0l4 18M13 24h22M14 39a4 4 0 108 0 4 4 0 10-8 0M26 39a4 4 0 108 0 4 4 0 10-8 0M22 38h4',
  spy: 'M8 8h32v24H22l-10 9v-9H8zM19 17q5-6 10 0 0 4-5 5v3M24 29v.5',
  stand: 'M8 9h32v23H22l-9 8v-8H8zM20 17a4 4 0 1 1 5 4v3M25 28v.5',
  impostor: 'M7 12h15v24H7zM26 12h15v24H26zM11 19h7M11 26h7M30 19l7 10M37 19l-7 10',
  doctor: 'M19 8h10v11h11v10H29v11H19V29H8V19h11z',
  silencer: 'M10 18h8l10-9v30l-10-9h-8zM34 19l10 10M44 19L34 29',
  eye: 'M4 24q20-24 40 0-20 24-40 0zM24 18a6 6 0 110 12 6 6 0 110-12z',
  joker: 'M8 36L5 14l11 9 8-15 8 15 11-9-3 22zM9 41h30',
  detective: 'M21 8a13 13 0 110 26 13 13 0 110-26zM30 30l12 12',
  sniper: 'M24 9a15 15 0 110 30 15 15 0 110-30zM24 2v12M24 34v12M2 24h12M34 24h12',
  citizen: 'M24 8a8 8 0 110 16 8 8 0 110-16zM8 42q2-14 16-14t16 14',
  home: 'M6 22L24 7l18 15v20H30V30H18v12H6z',
  admin: 'M24 5l16 6v12q0 14-16 20Q8 37 8 23V11zM17 24l5 5 10-11',
  user: 'M24 8a8 8 0 110 16 8 8 0 110-16zM8 42q2-14 16-14t16 14',
  share: 'M12 26a5 5 0 110-.1M36 12a5 5 0 110-.1M36 40a5 5 0 110-.1M16 23l16-9M16 28l16 9',
  moon: 'M32 6a19 19 0 1010 30A16 16 0 0132 6z',
  sun: 'M24 15a9 9 0 110 18 9 9 0 110-18zM24 3v6M24 39v6M3 24h6M39 24h6M9 9l4 4M35 35l4 4M39 9l-4 4M13 35l-4 4',
};
export type IconName = keyof typeof paths;
export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) =>
  <svg viewBox="0 0 48 48" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
export const GameIcon = ({ name }: { name: 'mafia' | 'spy' | 'impostor' | 'stand' }) => <Icon name={name} size={34} />;
export const roleIcon: Record<Role, IconName> = { sheikh: 'mafia', doctor: 'doctor', silencer: 'silencer', spy: 'eye', joker: 'joker', detective: 'detective', sniper: 'sniper', citizen: 'citizen' };
