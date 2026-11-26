// Sound from oscillators only — no audio files. A low engine drone follows the
// throttle, wind rises with speed, and short tones mark rings, warnings, a
// touchdown and a crash. Audio starts on the first user gesture.

/** Build the sound board; every call is safe before the first gesture. */
export function createAudio() {
  let context = null;
  let engineOscA = null;
  let engineOscB = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  /** Create the context and the always-on engine and wind voices. */
  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return;
    }
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextClass) return;
    context = new AudioContextClass();

    // Engine: two detuned saws through a low-pass, quiet at idle.
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineOscA = context.createOscillator();
    engineOscA.type = 'sawtooth';
    engineOscA.frequency.value = 52;
    engineOscB = context.createOscillator();
    engineOscB.type = 'sawtooth';
    engineOscB.frequency.value = 78;
    engineOscA.connect(filter);
    engineOscB.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(context.destination);
    engineOscA.start();
    engineOscB.start();

    // Wind: a looped noise buffer through a band-pass, louder with speed.
    const length = context.sampleRate;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 700;
    band.Q.value = 0.6;
    windGain = context.createGain();
    windGain.gain.value = 0;
    noise.connect(band);
    band.connect(windGain);
    windGain.connect(context.destination);
    noise.start();
  }

  /** Follow the flight: engine pitch and loudness track throttle and speed. */
  function setFlight(throttle, speed) {
    if (!context || muted) return;
    const now = context.currentTime;
    engineOscA.frequency.setTargetAtTime(48 + throttle * 46, now, 0.1);
    engineOscB.frequency.setTargetAtTime(72 + throttle * 68, now, 0.1);
    engineGain.gain.setTargetAtTime(0.05 + throttle * 0.1, now, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.16, speed * 0.0011), now, 0.15);
  }

  /** One short tone: frequency in Hz, seconds long, at the given gain. */
  function tone(frequency, seconds, gainValue, type = 'sine', when = 0) {
    if (!context || muted) return;
    const start = context.currentTime + when;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(gainValue, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  /** Three rising notes when a ring is collected. */
  function chime() {
    tone(660, 0.16, 0.16);
    tone(880, 0.16, 0.16, 'sine', 0.09);
    tone(1320, 0.24, 0.14, 'sine', 0.18);
  }

  /** Two square beeps for a warning. */
  function warning() {
    tone(880, 0.12, 0.1, 'square');
    tone(880, 0.12, 0.1, 'square', 0.16);
  }

  /** A low thud for a touchdown. */
  function thud() {
    tone(62, 0.3, 0.3, 'sine');
    tone(120, 0.18, 0.12, 'triangle', 0.02);
  }

  /** Noise burst and a falling tone for a crash. */
  function crash() {
    if (!context || muted) return;
    const now = context.currentTime;
    const length = Math.floor(context.sampleRate * 0.5);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / length);
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = 0.4;
    noise.connect(gain);
    gain.connect(context.destination);
    noise.start(now);
    tone(220, 0.5, 0.2, 'sawtooth', 0.05);
  }

  function setMuted(value) {
    muted = value;
    if (context) {
      const now = context.currentTime;
      if (engineGain) engineGain.gain.setTargetAtTime(0, now, 0.05);
      if (windGain) windGain.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  return { ensure, setFlight, chime, warning, thud, crash, setMuted };
}
