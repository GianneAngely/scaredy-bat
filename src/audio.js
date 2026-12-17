// Scaredy Bat sound: effects synthesized with Web Audio, plus one music loop (assets/music.js, see CREDITS.md).
// Music and effects have their own volume (SB.prefs "music" / "sfx"). Unlocked on the first tap or key.
// ?mute (every test run) keeps the game silent whatever the settings say.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  let ac = null, out = null, sfx = null, mus = null, echoIn = null, song = null, songBuf = null, wantSong = false;
  const forced = new URLSearchParams(location.search).has("mute");
  const vol = (k) => (forced ? 0 : SB.prefs.get(k));

  function init() {
    if (forced) return;
    if (ac) { if (ac.state === "suspended") ac.resume(); return; }
    try { ac = new (root.AudioContext || root.webkitAudioContext)(); } catch { return; }
    out = ac.createGain(); out.gain.value = 0.9; out.connect(ac.destination);
    sfx = ac.createGain(); sfx.gain.value = vol("sfx"); sfx.connect(out);
    mus = ac.createGain(); mus.gain.value = vol("music") * 0.55; mus.connect(out);
    // cave echo: delay with dark feedback
    echoIn = ac.createGain();
    const d = ac.createDelay(1), lp = ac.createBiquadFilter(), fb = ac.createGain(), wet = ac.createGain();
    d.delayTime.value = 0.27; lp.type = "lowpass"; lp.frequency.value = 1800; fb.gain.value = 0.42; wet.gain.value = 0.5;
    echoIn.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); wet.connect(sfx);
    if (wantSong) startSong();
  }
  // a hidden tab goes quiet (our own AudioContext, so Phaser does not do this for us) and picks up again on return
  document.addEventListener("visibilitychange", () => {
    if (!ac) return;
    if (document.hidden) ac.suspend(); else ac.resume();
  });
  SB.prefs.on(() => {
    if (!ac) return;
    sfx.gain.setTargetAtTime(vol("sfx"), ac.currentTime, 0.05);
    mus.gain.setTargetAtTime(vol("music") * 0.55, ac.currentTime, 0.1);
  });

  // the music loop: decoded once from the packed MP3, then looped. The file holds half a second of the loop's end
  // before it and half a second of its start after it, so the MP3's silent padding never makes a gap
  const LOOP_START = 0.5, LOOP_LENGTH = 55.384626; // seconds: 30 bars at 130 bpm
  function startSong() {
    wantSong = true;
    if (!ac || song || !SB.MUSIC_DATA) return;
    const play = () => {
      if (song || !songBuf) return;
      song = ac.createBufferSource();
      song.buffer = songBuf; song.loop = true; song.loopStart = LOOP_START; song.loopEnd = LOOP_START + LOOP_LENGTH;
      const g = ac.createGain(); g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(1, ac.currentTime + 3);
      song.connect(g); g.connect(mus); song.start(0, LOOP_START);
    };
    if (songBuf) return play();
    const b64 = SB.MUSIC_DATA.lonely_witch.split(",")[1], bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    ac.decodeAudioData(bytes.buffer, (buf) => { songBuf = buf; play(); }, () => { /* no music, game still works */ });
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
    o.connect(g); g.connect(sfx);
    if (echo) { const e = ac.createGain(); e.gain.value = echo; g.connect(e); e.connect(echoIn); }
    o.start(t); o.stop(t + dur + 0.05);
  }

  const SFX = {
    ping() { tone("sine", 1320, 1320, 0, 0.9, 0.25, 1); tone("sine", 1980, 1980, 0.04, 0.6, 0.1, 1); tone("triangle", 660, 660, 0, 0.5, 0.08, 0.6); },
    empty() { tone("triangle", 330, 250, 0, 0.12, 0.08); tone("triangle", 250, 200, 0.12, 0.14, 0.07); },
    recharge() { tone("sine", 1760, 1760, 0, 0.18, 0.05, 0.4); },
    flap() { tone("triangle", 240, 140, 0, 0.08, 0.05); },
    wall() { tone("triangle", 180, 90, 0, 0.12, 0.12); },
    land() { tone("triangle", 140, 90, 0, 0.06, 0.06); },
    found() { [0, 0.09, 0.18].forEach((a, i) => tone("square", 900 + i * 260, 1100 + i * 260, a, 0.08, 0.05)); },
    join() { tone("sine", 660, 990, 0, 0.18, 0.12); tone("sine", 990, 1320, 0.1, 0.18, 0.08); },
    bump() { tone("sawtooth", 300, 90, 0, 0.35, 0.12); tone("square", 1500, 2400, 0.05, 0.12, 0.04); },
    home() { [0, 0.12, 0.24].forEach((a, i) => tone("sine", [784, 988, 1175][i], [784, 988, 1175][i], a, 0.3, 0.15, 0.3)); },
    mushroom() { tone("sine", 523, 1046, 0, 0.5, 0.12, 0.6); },
    click() { tone("triangle", 700, 900, 0, 0.07, 0.07); },
    locked() { tone("square", 200, 160, 0, 0.1, 0.04); tone("square", 160, 130, 0.1, 0.12, 0.04); },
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
    gemseen() { tone("sine", 2093, 2093, 0, 0.4, 0.05, 0.8); },
    secret() { [0, 0.1, 0.2, 0.3].forEach((a, i) => tone("triangle", [392, 494, 587, 784][i], [392, 494, 587, 784][i], a, 0.25, 0.08, 0.5)); },
    clear() { [523, 659, 784, 1046].forEach((f, i) => tone("triangle", f, f, i * 0.13, 0.5, 0.15, 0.4)); },
  };
  // a gem chimes a step higher for each one found in the level
  function gem(n) { const f = [1047, 1319, 1568][Math.min(2, n - 1)] || 1047; tone("sine", f, f, 0, 0.35, 0.12, 0.6); tone("sine", f * 1.5, f * 1.5, 0.08, 0.3, 0.06, 0.6); }

  // little voices: Pip squeaks when scared, each friend has its own pitch and shape
  const VOICE = { pip: ["square", 1700, 2500, 2], moley: ["triangle", 520, 700, 2], ribbit: ["square", 300, 220, 2], tiny: ["sine", 2200, 2900, 3], shelly: ["sine", 600, 480, 1], dusty: ["sine", 1400, 1900, 2] };
  function squeak(who, soft = 1) {
    const [type, f0, f1, n] = VOICE[who] || VOICE.pip;
    for (let i = 0; i < n; i++) tone(type, f0, f1, i * 0.08, 0.07, (type === "square" ? 0.04 : 0.09) * soft);
  }
  const safe = (f) => (...a) => { try { f(...a); } catch { /* audio is optional */ } };

  SB.audio = { init, music: safe(startSong), play: safe((name) => SFX[name]?.()), gem: safe(gem), squeak: safe(squeak), silent: () => forced, state: () => ac?.state };
})(window);
