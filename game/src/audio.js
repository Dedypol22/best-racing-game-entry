// audio.js — procedural WebAudio for SLIPSTREAM SURGE: an engine hum whose
// pitch follows speed, start-light beeps, scrape noise, surge whoosh.
// No audio files; the context starts lazily on the first user gesture.
export function createAudio() {
  const audio = {
    ctx: null, muted: false, engineOsc: null, engineGain: null, engineFilter: null,
  };
  function ensure() {
    if (audio.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio.ctx = new AC();
    audio.engineOsc = audio.ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineFilter = audio.ctx.createBiquadFilter();
    audio.engineFilter.type = 'lowpass';
    audio.engineFilter.frequency.value = 420;
    audio.engineGain = audio.ctx.createGain();
    audio.engineGain.gain.value = 0;
    audio.engineOsc.connect(audio.engineFilter);
    audio.engineFilter.connect(audio.engineGain);
    audio.engineGain.connect(audio.ctx.destination);
    audio.engineOsc.start();
  }
  audio.unlock = () => { ensure(); if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume(); };
  audio.toggleMute = () => {
    audio.muted = !audio.muted;
    if (audio.engineGain) audio.engineGain.gain.value = 0;
    return audio.muted;
  };
  audio.setEngine = (speedFrac, throttle, surging) => {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const freq = 55 + speedFrac * 165 + (surging ? 40 : 0);
    audio.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    audio.engineFilter.frequency.setTargetAtTime(320 + speedFrac * 900, t, 0.08);
    audio.engineGain.gain.setTargetAtTime(throttle ? 0.045 + speedFrac * 0.03 : 0.012, t, 0.09);
  };
  audio.stopEngine = () => {
    if (audio.engineGain) audio.engineGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.05);
  };
  function beep(freq, dur, gain) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    osc.type = 'square'; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(audio.ctx.destination);
    osc.start(t); osc.stop(t + dur);
  }
  function noise(dur, gain, freq) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const len = Math.floor(audio.ctx.sampleRate * dur);
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource(); src.buffer = buf;
    const f = audio.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = audio.ctx.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(audio.ctx.destination);
    src.start(t);
  }
  audio.cue = (type) => {
    ensure();
    if (type === 'lightBeep') beep(440, 0.16, 0.08);
    else if (type === 'greenBeep') beep(880, 0.4, 0.1);
    else if (type === 'lapBeep') beep(660, 0.12, 0.05);
    else if (type === 'scrape') noise(0.18, 0.12, 2400);
    else if (type === 'surge') { noise(0.5, 0.1, 900); beep(520, 0.3, 0.04); }
    else if (type === 'boost') beep(740, 0.18, 0.05);
    else if (type === 'finish') { beep(660, 0.18, 0.07); setTimeout(() => beep(880, 0.3, 0.07), 160); }
  };
  return audio;
}
