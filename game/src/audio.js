// Procedural sound: a puttering engine, slipstream, and post-room chimes.
// No audio files; everything is oscillators and filtered noise.
export function createAudio() {
  let ctx = null, engine = null, engineGain = null, windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass'; lowpass.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(lowpass).connect(engineGain).connect(ctx.destination);
    engine.start();
    const noise = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buf; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 900; band.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(band).connect(windGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.16, when = 0) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    const t0 = ctx.currentTime + when;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  return {
    start() { ensure(); },
    toggleMute() { muted = !muted; if (muted && engineGain) engineGain.gain.value = 0; return muted; },
    update(plane) {
      if (!ctx || muted) return;
      const putter = 46 + plane.throttle * 88 + plane.speed * 0.35;
      engine.frequency.setTargetAtTime(putter, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(plane.crashed ? 0 : 0.028 + plane.throttle * 0.075,
        ctx.currentTime, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.11, plane.speed * 0.0013),
        ctx.currentTime, 0.15);
    },
    ring() { tone(880, 0.35); tone(1318, 0.5, 'sine', 0.14, 0.09); },
    delivered() { tone(659, 0.3); tone(880, 0.3, 'sine', 0.15, 0.12); tone(1174, 0.55, 'sine', 0.15, 0.24); },
    thud() { tone(92, 0.28, 'triangle', 0.3); },
    stallHorn() { tone(1180, 0.16, 'square', 0.045); },
    crash() { tone(58, 0.9, 'triangle', 0.4); tone(41, 1.2, 'sine', 0.4, 0.05); },
  };
}
