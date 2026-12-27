import type { Member } from '../data/members';
import logo from '../assets/logo.jpg';

export const Logo = ({ size = 120 }: { size?: number }) => <img className="logo" src={logo} width={size} height={size} alt="شعار المحترمين" />;

/** صورة رمزية مؤقتة: أول حرف من اسم العضو. */
export const Avatar = ({ member, size = 48 }: { member: Member; size?: number }) =>
  <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.45 }} aria-hidden="true">{member.name.trim()[0]}</span>;

export function GameIcon({ name }: { name: 'mafia' | 'spy' | 'impostor' }) {
  const paths = {
    mafia: 'M6 30h36M11 30l4-18q9-6 18 0l4 18M13 24h22M14 39a4 4 0 108 0 4 4 0 10-8 0M26 39a4 4 0 108 0 4 4 0 10-8 0M22 38h4',
    spy: 'M8 8h32v24H22l-10 9v-9H8zM19 17q5-6 10 0 0 4-5 5v3M24 29v.5',
    impostor: 'M7 12h15v24H7zM26 12h15v24H26zM11 19h7M11 26h7M30 19l7 10M37 19l-7 10',
  };
  return <svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
