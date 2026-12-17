let audioContext: AudioContext | null = null;
let lastCollisionAt = -Infinity;
let paperNoise: AudioBuffer | null = null;
let cluster = 0;

const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  if (!audioContext) {
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) return null;
    audioContext = new AudioContextClass();
  }
  if (audioContext.state === 'suspended') {
    void audioContext.resume();
  }
  return audioContext;
};

const playTone = (
  frequency: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'sine',
  delay = 0
) => {
  const context = getAudioContext();
  if (!context) return;

  const startAt = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, startAt);
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + 0.02);
};

export const playPlaceSound = () => {
  playTone(310, 0.06, 0.035, 'triangle');
  playTone(190, 0.09, 0.025, 'sine', 0.025);
};

export const playCollisionSound = (impactVelocity: number) => {
  const now = performance.now();
  if (!Number.isFinite(impactVelocity) || impactVelocity < .35 || now - lastCollisionAt < 38) return;
  const context = getAudioContext();
  if (!context) return;
  cluster = now - lastCollisionAt < 140 ? Math.min(6, cluster + 1) : 0;
  lastCollisionAt = now;
  const strength = Math.min(1, impactVelocity / 5);
  const level = (.014 + .032 * strength) / (1 + cluster * .12);
  playTone(130 + strength * 88 + Math.random() * 20, .055 + strength * .035, level, 'triangle');

  // Share the paper rustle sample across the whole collapse, varying its pitch per impact.
  if (!paperNoise) {
    paperNoise = context.createBuffer(1, Math.ceil(context.sampleRate * .16), context.sampleRate);
    const data = paperNoise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  const at = context.currentTime;
  source.buffer = paperNoise;
  source.playbackRate.value = .85 + Math.random() * .3;
  filter.type = 'bandpass';
  filter.frequency.value = 1100 + strength * 2100;
  gain.gain.setValueAtTime(level * 2, at);
  gain.gain.exponentialRampToValueAtTime(.0001, at + .04 + strength * .08);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(at);
};

export const playCountdownSound = (finalTick = false) => {
  playTone(finalTick ? 660 : 440, finalTick ? 0.16 : 0.09, 0.04, 'square');
};

export const playSuccessSound = () => {
  playTone(440, 0.18, 0.04, 'triangle');
  playTone(554, 0.18, 0.04, 'triangle', 0.12);
  playTone(659, 0.3, 0.05, 'triangle', 0.24);
};

export const playFailureSound = () => {
  playTone(220, 0.2, 0.04, 'sawtooth');
  playTone(165, 0.35, 0.035, 'sawtooth', 0.14);
};
