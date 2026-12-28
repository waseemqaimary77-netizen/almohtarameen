/** لإضافة لعبة: أضف سطراً هنا ثم مجلد قواعدها داخل src/game. */
export const games = [
  { id: 'mafia', name: 'مافيا المحترمين', available: true, icon: 'mafia' },
  { id: 'spy', name: 'مين برا السالفة', available: true, icon: 'spy' },
  { id: 'impostor', name: 'أمبوستر الكلمة', available: true, icon: 'impostor' },
  { id: 'stand', name: 'صاحب الموقف', available: true, icon: 'stand' },
] as const;
export type GameId = (typeof games)[number]['id'];
