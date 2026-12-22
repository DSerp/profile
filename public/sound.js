// Sound, off until asked for. Each colour is a note: the request travels on the root, the server
// adds the third, the way back adds the fifth, and white is the whole chord.

import { AT, seg, smooth } from "./film.js";

const ROOT = 73.42; // D
const NOTES = [[1, 2, 3.002], [2.52, 5.04, 7.56], [3, 6.004, 8.99]]; // red, green, blue

export function createSound() {
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const out = ac.createGain(); out.gain.value = 0;
  const squeeze = ac.createDynamicsCompressor(); out.connect(squeeze); squeeze.connect(ac.destination);
  const low = ac.createBiquadFilter(); low.type = "lowpass"; low.frequency.value = 500; low.Q.value = 0.8; low.connect(out);

  const voices = NOTES.map((parts, i) => {
    const g = ac.createGain(); g.gain.value = 0; g.connect(low);
    parts.forEach((k, j) => {
      const o = ac.createOscillator(), a = ac.createGain();
      o.type = j ? "sine" : "triangle"; o.frequency.value = ROOT * k; o.detune.value = (i - 1) * 4 + j * 3;
      a.gain.value = 0.2 / (j + 1); o.connect(a); a.connect(g); o.start();
      const wob = ac.createOscillator(), w = ac.createGain(); wob.frequency.value = 0.07 + 0.05 * (i + j); w.gain.value = 5; wob.connect(w); w.connect(o.detune); wob.start();
    });
    return g;
  });

  const n = ac.sampleRate * 2, noise = ac.createBuffer(1, n, ac.sampleRate), d = noise.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const air = ac.createBufferSource(); air.buffer = noise; air.loop = true;
  const band = ac.createBiquadFilter(); band.type = "bandpass"; band.Q.value = 0.9; band.frequency.value = 400;
  const wind = ac.createGain(); wind.gain.value = 0; air.connect(band); band.connect(wind); wind.connect(out); air.start();

  function strike(k, level) {
    const t = ac.currentTime;
    for (const [m, v] of [[1, 1], [2, 0.5], [3.01, 0.22]]) {
      const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = ROOT * k * m;
      g.gain.setValueAtTime(level * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6); o.connect(g); g.connect(out); o.start(t); o.stop(t + 2.7);
    }
  }
  // moments that ring as the film passes them, either way
  const bells = [[AT.room, 4, 0.10], [AT.glass, 6, 0.08], [AT.globe + 1.56, 5.04, 0.12], [AT.hall + 0.82, 5.04, 0.10], [AT.back, 6, 0.10], [AT.screen + 0.17, 8, 0.10], [AT.screen + 1.15, 8, 0.12]];

  let on = false, last = 0;
  return {
    get on() { return on; },
    async toggle() { await ac.resume(); on = !on; out.gain.setTargetAtTime(on ? 0.75 : 0, ac.currentTime, 0.15); return on; },
    update(u, speed, visible) {
      if (!on) { last = u; return; }
      const t = ac.currentTime, v = visible ? 1 : 0, set = (p, x, k = 0.12) => p.setTargetAtTime(x, t, k);
      const inside = smooth(seg(u, 0.5, 1.6)) * v, white = smooth(seg(u, AT.screen + 0.45, AT.screen + 1.05));
      set(voices[0].gain, inside * (0.75 + 0.25 * white));
      set(voices[1].gain, inside * smooth(seg(u, AT.hall - 0.14, AT.hall + 0.36)) * (0.35 + 0.4 * Math.max(1 - Math.abs(u - AT.hall - 0.76) / 0.8, white, 0)));
      set(voices[2].gain, inside * smooth(seg(u, AT.back - 0.24, AT.back + 0.16)) * 0.6);
      set(low.frequency, 260 + 1500 * Math.min(1, speed) + 1900 * white + 500 * smooth(seg(u, AT.back, AT.screen)), 0.2);
      set(wind.gain, inside * Math.min(0.32, speed * 0.26 + 0.05 * smooth(seg(u, AT.hall, AT.hall + 0.3)) * (1 - smooth(seg(u, AT.back - 0.14, AT.back + 0.06)))), 0.1);
      set(band.frequency, 260 + 1500 * Math.min(1.5, speed), 0.12);
      for (const [at, k, l] of bells) if ((last < at) !== (u < at) && Math.abs(u - last) < 0.5) strike(k, l);
      last = u;
    },
  };
}
