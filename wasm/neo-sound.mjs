// The sounds of the review, made by the browser itself: no audio files are
// loaded, so the page stays self-contained and works offline. Each sound is
// a short envelope over a few oscillators, tuned so that the different
// verdicts are told apart by ear.
//
// The sounds follow the reduced-motion setting of the coach: when motion is
// turned off the page is meant to be quiet as well.

const VOICES = {
  // A move that was right: a clear, rising two-note figure.
  good: { notes: [[523.25, 0.00, 0.10], [783.99, 0.09, 0.16]], wave: 'triangle', gain: 0.16 },
  // A move that was playable but not best: one plain note.
  ok: { notes: [[587.33, 0.00, 0.13]], wave: 'sine', gain: 0.13 },
  // A slip: a low note that bends down.
  slip: { notes: [[392.00, 0.00, 0.16]], wave: 'triangle', gain: 0.14, bend: -0.18 },
  // A real mistake: two low notes, the second one lower still.
  bad: { notes: [[311.13, 0.00, 0.14], [233.08, 0.11, 0.24]], wave: 'sawtooth', gain: 0.12, bend: -0.1 },
  // A mate or a forced win: a small fanfare.
  mate: { notes: [[523.25, 0.00, 0.10], [659.25, 0.08, 0.10], [783.99, 0.16, 0.26]],
    wave: 'triangle', gain: 0.16 },
  // The page is ready: a soft click.
  tick: { notes: [[1046.50, 0.00, 0.04]], wave: 'sine', gain: 0.07 },
};

/** A short sound, made of oscillators; it never touches the network. */
export function playSound(name, { volume = 1, context = null } = {}) {
  const voice = VOICES[name];
  if (!voice) return false;
  const audio = context || (typeof AudioContext === 'function' ? new AudioContext() : null);
  if (!audio) return false;
  try {
    if (audio.state === 'suspended') void audio.resume();
    const now = audio.currentTime;
    const master = audio.createGain();
    master.gain.value = Math.max(0, Math.min(1, volume)) * voice.gain;
    master.connect(audio.destination);
    for (const [frequency, at, length] of voice.notes) {
      const oscillator = audio.createOscillator();
      const envelope = audio.createGain();
      oscillator.type = voice.wave;
      oscillator.frequency.setValueAtTime(frequency, now + at);
      if (voice.bend) oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(40, frequency * (1 + voice.bend)), now + at + length);
      envelope.gain.setValueAtTime(0.0001, now + at);
      envelope.gain.exponentialRampToValueAtTime(1, now + at + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + at + length);
      oscillator.connect(envelope); envelope.connect(master);
      oscillator.start(now + at); oscillator.stop(now + at + length + 0.02);
    }
  } catch {
    return false;
  }
  return true;
}

/** The sound that goes with a move's class, as the coach names it. */
export function soundForVerdict(title) {
  if (!title) return 'ok';
  if (/мат/i.test(title)) return 'mate';
  if (/Серьёзная ошибка/i.test(title) || title === 'Ошибка' || title === 'blunder') return 'bad';
  if (/Неточность/i.test(title) || title === 'inaccuracy') return 'slip';
  if (/Лучший найденный ход|Близко к лучшему/i.test(title)
      || title === 'Превосходно' || title === 'Хорошо') return 'good';
  return 'ok';
}

export const SOUND_NAMES = Object.keys(VOICES);
