/** لإضافة لعبة: أضف سطراً هنا ثم مجلد قواعدها داخل src/game. */
export const games = [
  { id: 'mafia', name: 'مافيا المحترمين', available: true, icon: 'mafia' },
  { id: 'spy', name: 'مين برا السالفة', available: false, icon: 'spy' },
  { id: 'impostor', name: 'أمبوستر الكلمة', available: false, icon: 'impostor' },
] as const;
export type GameId = (typeof games)[number]['id'];
