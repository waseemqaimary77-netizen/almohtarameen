/** إعدادات «صاحب الموقف»: عدد الجولات ومؤقت اختياري لكل مرحلة. */
import { MAX_ROUNDS, standTimes, type StandSettings } from '../game/stand';

export function StandOptions({ value, disabled, onChange }: { value: StandSettings; disabled: boolean; onChange: (s: StandSettings) => void }) {
  const timers = [['write', 'مؤقت الكتابة'], ['talk', 'مؤقت دور النقاش'], ['vote', 'مؤقت التصويت']] as const;
  return (
    <>
      <div className="stepper">
        <span>عدد الجولات</span>
        <button aria-label="جولات أقل" disabled={disabled || value.rounds <= 1} onClick={() => onChange({ ...value, rounds: value.rounds - 1 })}>−</button>
        <output>{value.rounds}</output>
        <button aria-label="جولات أكثر" disabled={disabled || value.rounds >= MAX_ROUNDS} onClick={() => onChange({ ...value, rounds: value.rounds + 1 })}>+</button>
      </div>
      {timers.map(([key, label]) => (
        <label key={key} className="timer-row"><span>{label}</span>
          <select aria-label={label} disabled={disabled} value={value[key]} onChange={e => onChange({ ...value, [key]: Number(e.target.value) })}>
            {standTimes[key].map(t => <option key={t} value={t}>{t ? `${t} ثانية` : 'بدون'}</option>)}
          </select>
        </label>
      ))}
    </>
  );
}
