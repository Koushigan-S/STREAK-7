const SOUND_STORAGE_KEY = 'streak7_sound_enabled';

let sharedAudioCtx: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
};

export const isSoundEnabled = (): boolean => {
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
};

export const setSoundEnabled = (enabled: boolean): void => {
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
};

const playTone = (
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  startOffset = 0,
  gainPeak = 0.12
) => {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
};

export const playCheckSound = (): void => {
  if (!isSoundEnabled()) return;
  playTone(587.33, 0.09, 'triangle', 0, 0.11); // D5
  playTone(880, 0.14, 'triangle', 0.055, 0.12); // A5
};

export const playTapSound = (): void => {
  if (!isSoundEnabled()) return;
  playTone(440, 0.06, 'sine', 0, 0.06);
};

export const playCelebrationSound = (): void => {
  if (!isSoundEnabled()) return;
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((freq, idx) => {
    playTone(freq, 0.22, 'triangle', idx * 0.08, 0.13);
  });
};
