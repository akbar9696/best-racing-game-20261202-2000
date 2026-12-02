// Sound, synthesised live with WebAudio — no audio files, no network. The engine is
// two detuned oscillators whose pitch follows speed; hard cornering adds filtered
// noise for tyre squeal; the countdown and the finish get short beeps. Everything is
// created on the first user gesture, so a silent page load stays silent.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineGain);
      engineOsc2.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      engineOsc2.start();

      const noiseLength = context.sampleRate;
      const noiseBuffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = noiseBuffer;
      skidSource.loop = true;
      skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidFilter.Q.value = 1.2;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(context.destination);
      skidSource.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  function beep(frequency, seconds, when) {
    if (!context) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, context.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.22, context.currentTime + when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + when + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(context.currentTime + when);
    osc.stop(context.currentTime + when + seconds + 0.05);
  }

  return {
    /** Call from a user gesture; safe to call any time. */
    unlock() {
      ensure();
    },
    /** Engine pitch and volume from speed (px/s) and throttle 0..1. */
    engine(speed, throttle) {
      if (!context || !engineOsc) return;
      const revs = 55 + (speed / 600) * 165 + throttle * 22;
      engineOsc.frequency.setTargetAtTime(revs, context.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(revs * 1.5 + 3, context.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(0.028 + throttle * 0.035, context.currentTime, 0.08);
    },
    /** Tyre squeal while drifting (0..1) or scraping the wall. */
    skid(amount) {
      if (!context || !skidGain) return;
      skidGain.gain.setTargetAtTime(amount * 0.11, context.currentTime, 0.05);
    },
    countdownBeep(light) {
      if (!ensure()) return;
      beep(light === 0 ? 880 : 440, light === 0 ? 0.5 : 0.18, 0);
    },
    finishJingle() {
      if (!ensure()) return;
      beep(523, 0.16, 0);
      beep(659, 0.16, 0.16);
      beep(784, 0.32, 0.32);
    },
    silence() {
      if (!context) return;
      if (engineGain) engineGain.gain.setTargetAtTime(0, context.currentTime, 0.05);
      if (skidGain) skidGain.gain.setTargetAtTime(0, context.currentTime, 0.05);
    },
  };
}
