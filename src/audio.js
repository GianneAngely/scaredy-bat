// Scaredy Bat sounds, all synthesized with Web Audio (no files). Unlocked on the first tap.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  let ac = null, out = null, echoIn = null;

  const forced = new URLSearchParams(location.search).has("mute"); // tests: never a sound
  let pref = false;
  try { pref = localStorage.getItem("scaredybat.mute") === "1"; } catch { /* private mode */ }
  const muted = () => forced || pref;
  function setMuted(m) {
    pref = m;
    try { localStorage.setItem("scaredybat.mute", m ? "1" : "0"); } catch { /* private mode */ }
    if (out) out.gain.value = muted() ? 0 : 0.7;
  }

  function init() {
    if (muted()) return;
    if (ac) { if (ac.state === "suspended") ac.resume(); out.gain.value = 0.7; return; }
    try { ac = new (root.AudioContext || root.webkitAudioContext)(); } catch { return; }
    out = ac.createGain();
    out.gain.value = 0.7;
    out.connect(ac.destination);
    // cave echo: delay with dark feedback
    echoIn = ac.createGain();
    const d = ac.createDelay(1), lp = ac.createBiquadFilter(), fb = ac.createGain(), wet = ac.createGain();
    d.delayTime.value = 0.27; lp.type = "lowpass"; lp.frequency.value = 1800; fb.gain.value = 0.42; wet.gain.value = 0.5;
    echoIn.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); wet.connect(out);
  }

  function tone(type, f0, f1, at, dur, peak, echo = 0) {
    if (!ac) return;
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out);
    if (echo) { const e = ac.createGain(); e.gain.value = echo; g.connect(e); e.connect(echoIn); }
    o.start(t); o.stop(t + dur + 0.05);
  }

  const SFX = {
    ping() { tone("sine", 1320, 1320, 0, 0.9, 0.25, 1); tone("sine", 1980, 1980, 0.04, 0.6, 0.1, 1); tone("triangle", 660, 660, 0, 0.5, 0.08, 0.6); },
    empty() { tone("square", 220, 180, 0, 0.12, 0.05); },
    flap() { tone("triangle", 240, 140, 0, 0.08, 0.05); },
    found() { [0, 0.09, 0.18].forEach((a, i) => tone("square", 900 + i * 260, 1100 + i * 260, a, 0.08, 0.05)); },
    join() { tone("sine", 660, 990, 0, 0.18, 0.12); },
    bump() { tone("sawtooth", 300, 90, 0, 0.35, 0.12); tone("square", 1500, 2400, 0.05, 0.12, 0.04); },
    home() { [0, 0.12, 0.24].forEach((a, i) => tone("sine", [784, 988, 1175][i], [784, 988, 1175][i], a, 0.3, 0.15, 0.3)); },
    mushroom() { tone("sine", 523, 1046, 0, 0.5, 0.12, 0.6); },
    click() { tone("triangle", 700, 900, 0, 0.07, 0.07); },
    shake() { tone("square", 90, 70, 0, 0.4, 0.04); },
    crash() { tone("sawtooth", 200, 60, 0, 0.3, 0.1); },
    spider() { [0, 0.07].forEach((a) => tone("square", 1800, 2600, a, 0.06, 0.05)); },
    douse() { tone("sine", 900, 300, 0, 0.35, 0.12); },
    splash() { tone("sine", 1400, 2200, 0, 0.05, 0.02, 0.5); },
    firefly() { [0, 0.06, 0.12].forEach((a, i) => tone("sine", 1568 + i * 200, 1568 + i * 200, a, 0.15, 0.06, 0.4)); },
    gust() { tone("sawtooth", 120, 90, 0, 0.6, 0.015); },
    dig() { [0, 0.08, 0.16].forEach((a) => tone("triangle", 160, 110, a, 0.07, 0.08)); },
    hop() { tone("sine", 420, 840, 0, 0.14, 0.09); },
    bridge() { [0, 0.07, 0.14, 0.21].forEach((a, i) => tone("sine", 660 + i * 165, 660 + i * 165, a, 0.2, 0.07, 0.5)); },
    clear() { [523, 659, 784, 1046].forEach((f, i) => tone("triangle", f, f, i * 0.13, 0.5, 0.15, 0.4)); },
  };

  // little voices: Pip squeaks when scared, each friend has its own pitch and shape
  const VOICE = { pip: ["square", 1700, 2500, 2], moley: ["triangle", 520, 700, 2], ribbit: ["square", 300, 220, 2], tiny: ["sine", 2200, 2900, 3], shelly: ["sine", 600, 480, 1], dusty: ["sine", 1400, 1900, 2] };
  function squeak(who) {
    const [type, f0, f1, n] = VOICE[who] || VOICE.pip;
    for (let i = 0; i < n; i++) tone(type, f0, f1, i * 0.08, 0.07, type === "square" ? 0.04 : 0.09);
  }

  SB.audio = { init, muted, setMuted, pref: () => pref, play: (name) => { try { SFX[name]?.(); } catch { /* audio is optional */ } }, squeak: (w) => { try { squeak(w); } catch { /* optional */ } } };
})(window);
