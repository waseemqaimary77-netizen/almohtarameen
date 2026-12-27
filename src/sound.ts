/** أصوات اللعبة. المتصفح يمنع التشغيل قبل أول لمسة من المستخدم، لذلك نتجاهل الرفض بهدوء. */
const files = { gameStart: '/sounds/game-start.mp3' } as const;
export function playSound(name: keyof typeof files) {
  try { void new Audio(files[name]).play().catch(() => {}); } catch { /* الصوت غير متاح */ }
}
