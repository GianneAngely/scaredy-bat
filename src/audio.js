// Scaredy Bat sounds, all synthesized with Web Audio (no files). Unlocked on the first tap.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  let ac = null, out = null, echoIn = null;

  const muted = () => {
    if (new URLSearchParams(location.search).has("mute")) return true;
    try { return localStorage.getItem("scaredybat.mute") === "1"; } catch { return false; }
  };

  function init() {
    if (muted()) return;
    if (ac) { if (ac.state === "suspended") ac.resume(); return; }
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
    clear() { [523, 659, 784, 1046].forEach((f, i) => tone("triangle", f, f, i * 0.13, 0.5, 0.15, 0.4)); },
  };

  SB.audio = { init, play: (name) => { try { SFX[name]?.(); } catch { /* audio is optional */ } } };
})(window);
