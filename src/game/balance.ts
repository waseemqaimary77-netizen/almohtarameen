export interface RoleSettings { silencer: boolean; spy: boolean; joker: boolean; detective: boolean; sniper: boolean; doctorSelfHeal: boolean; announcer: boolean; }
export const defaultSettings: RoleSettings = { silencer: false, spy: false, joker: false, detective: true, sniper: false, doctorSelfHeal: true, announcer: true };

export const optionalRoles = [
  { key: 'silencer', name: 'مافيا التسكيت – أحمد عفيفي', desc: 'من المافيا، يُسكت لاعباً في كل جولة.' },
  { key: 'spy', name: 'الجاسوس – وسيم قيمري', desc: 'من المافيا، يقترح الضحية ويقرر إذا مات الشيخ.' },
  { key: 'joker', name: 'الجوكر – أنس أبو رميلة', desc: 'مستقل، يفوز إذا أخرجه التصويت.' },
  { key: 'detective', name: 'المحقق – المحنك', desc: 'يفحص لاعباً كل ليلة: مافيا أو ليس مافيا.' },
  { key: 'sniper', name: 'قناص المحترمين – إبراهيم رويدي', desc: 'طلقة واحدة، وإن أخطأ خرج هو.' },
] as const;

/** errors تمنع البدء، warnings تنبّه المضيف فقط. */
export function checkBalance(players: number, s: RoleSettings) {
  const mafia = 1 + Number(s.silencer) + Number(s.spy);
  const special = mafia + 1 + Number(s.joker) + Number(s.detective) + Number(s.sniper);
  const others = players - mafia - Number(s.joker);
  const errors: string[] = [], warnings: string[] = [];
  if (players < 5) errors.push(`تحتاج ${5 - players} على الأقل لإكمال الحد الأدنى (5 لاعبين).`);
  else {
    if (special > players) errors.push(`الأدوار المختارة (${special}) أكثر من عدد اللاعبين (${players}).`);
    if (mafia >= others) errors.push('المافيا تساوي المواطنين أو تزيد، فتنتهي المباراة قبل أن تبدأ.');
    else if (mafia * 3 > players) warnings.push('المافيا كثيرة على هذا العدد وقد تكون المباراة قصيرة.');
  }
  return { mafia, errors, warnings };
}
