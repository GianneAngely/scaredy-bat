// Player settings, saved in localStorage: music and sound volume (0-1), reduce motion, text size, control scheme.
// SB.prefs.get(k) / SB.prefs.set(k, v); listeners on SB.prefs.on(fn) hear every change.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const KEY = "scaredybat.prefs";
  const DEF = { music: 0.6, sfx: 0.8, motion: "full", text: "normal" };
  let data = { ...DEF };
  try {
    Object.assign(data, JSON.parse(localStorage.getItem(KEY)) || {});
    // older saves only had a sound on/off switch
    if (localStorage.getItem("scaredybat.mute") === "1" && !localStorage.getItem(KEY)) data.music = data.sfx = 0;
  } catch { /* private mode */ }
  const fns = [];
  SB.prefs = {
    get: (k) => data[k],
    set(k, v) {
      data[k] = v;
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode */ }
      fns.forEach((f) => f(k, v));
    },
    on: (f) => fns.push(f),
    reset() { data = { ...DEF }; try { localStorage.removeItem(KEY); } catch { /* private mode */ } fns.forEach((f) => f()); },
  };
  SB.calm = () => SB.prefs.get("motion") === "reduced"; // reduce motion: no shake, flashes or trembling
  SB.textK = () => (SB.prefs.get("text") === "large" ? 1.25 : 1);
})(typeof window !== "undefined" ? window : globalThis);
