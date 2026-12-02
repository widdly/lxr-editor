import { LXR } from "./params.js";
import { VOICES, CANVAS } from "./layout.js";
import { LxrMidi } from "./midi.js";

const PARAMS = LXR.params;
// Global morph has no CC/NRPN table entry: the LXR takes it as CC1 on the
// Global channel (doubled to its 0-255 range) and sends it the same way, halved.
PARAMS.PAR_MORPH = { ...PARAMS.PAR_MORPH, cc: 1 };
// Controls in the top bar (not on a voice page).
const TOP_KEYS = ["PAR_VOICE_DECIMATION_ALL", "PAR_MORPH"];
const LISTS = LXR.lists;
const KIT = LXR.kit;
const STORE_KEY = "lxr-editor:v1";
const WAVEFORM_MENU = "2";

// ---------- persistent state (per-browser convenience only) ----------
// values: the editor's parameters, in the LXR's stored domain (the bytes of a
// .SND kit file). kit: all END_OF_KIT_PARAMETERS bytes of the current kit, so
// the ones the editor has no control for (envelope position, kit version...)
// survive a load -> save. Starts as the LXR's first preset kit (P000.SND).
const state = {
  values: {},                 // "PAR_X" -> value, absent = unknown
  kit: null,                  // { name: 8 chars, raw: [END_OF_KIT_PARAMETERS bytes] }
  settings: { out: "", inp: "", channel: 1, samples: 0, voice: "d1", interval: 3 },
};
function load() {
  let fresh = true;
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (s && s.values) { state.values = s.values; fresh = false; }
    if (s && s.kit && Array.isArray(s.kit.raw) && s.kit.raw.length === KIT.length) state.kit = s.kit;
    if (s && s.settings) Object.assign(state.settings, s.settings);
  } catch (e) { /* storage unavailable: start fresh */ }
  if (!state.kit) state.kit = { name: KIT.defaultKit.name, raw: KIT.defaultKit.values.slice() };
  if (fresh) valuesFromRaw(state.kit.raw);
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }, 300);
}

// ---------- value semantics, mirroring the LXR menu display ----------
function noteName(num) {
  const names = ["C ", "C#", "D ", "D#", "E ", "F ", "F#", "G ", "G#", "A ", "A#", "B "];
  return (names[num % 12] + Math.floor(num / 12)).replace(" ", "");
}
// Informative names for the LXR's value lists, index for index with its
// menu tables (MenuText.h); meanings from the Catalyst manual. Any entry the
// firmware adds beyond these falls back to the LXR's own abbreviation.
const VALUE_NAMES = {
  1: ["Low pass", "High pass", "Band pass", "Unity band pass", "Notch", "Peak", "Low pass 2", "Off"],
  2: ["Sine", "Triangle", "Sawtooth", "Rectangle", "Noise", "Cymbal"],
  3: ["Stereo 1", "Stereo 2", "Mono L1", "Mono R1", "Mono L2", "Mono R2"],
  5: ["Off", "4 bars", "2 bars", "1 bar", "1/2", "1/3", "1/4", "1/6", "1/8", "1/12", "1/16", "1/32"],
  6: ["Sine", "Triangle", "Saw up", "Saw down", "Square", "Random", "Exp saw up", "Exp saw down", "Exp triangle",
      "One-shot sine", "One-shot triangle", "One-shot saw up", "One-shot saw down", "One-shot square",
      "One-shot random", "One-shot exp saw up", "One-shot exp saw down", "One-shot exp triangle"],
  7: ["Off", "Voice 1", "Voice 2", "Voice 3", "Voice 4", "Voice 5", "Voice 6"],
  10: ["Snappy", "Offset", "Click", "Click 2", "Tick", "Acoustic kick", "Rim shot", "Drip", "Hat", "Clap",
       "Kick 2", "Snare", "Tom", "Finger snap"],
};
// Extra detail shown only in the open list.
const VALUE_DETAIL = {
  1: { 3: "Unity band pass (0 dB peak)", 6: "Low pass 2 (alternative 2-pole)" },
  2: { 3: "Rectangle (square)", 5: "Cymbal (909-style crash sample)" },
  6: { 6: "Exponential saw up", 7: "Exponential saw down", 8: "Exponential triangle",
       15: "One-shot exponential saw up", 16: "One-shot exponential saw down", 17: "One-shot exponential triangle" },
  10: { 0: "Snappy (fast pitch envelope)", 1: "Offset (start phase)" },
};
function listFor(p) {
  const menu = String(p.menu);
  const names = VALUE_NAMES[menu] || [];
  const base = (LISTS[menu] || []).map((abbr, i) => names[i] ?? abbr);
  if (menu !== WAVEFORM_MENU) return base;
  const n = Math.max(0, Math.min(state.settings.samples | 0, 128 - base.length));
  return base.concat(Array.from({ length: n }, (_, i) => "Sample " + i));
}
function meta(key) {
  const p = PARAMS[key];
  if (!p) return null;
  const m = { key, p, kind: "knob", min: 0, max: 127, fmt: (v) => String(v) };
  m.disabled = p.excluded || (p.cc == null && p.nrpn == null);
  m.why = p.excluded ? "Set on the LXR (Catalyst does not exchange this target over MIDI)"
        : m.disabled ? "Not available over MIDI; set it on the LXR" : "";
  switch (p.type) {
    case "DTYPE_PM63": m.fmt = (v) => String(v - 63); break;
    case "DTYPE_MENU": {
      const list = listFor(p);
      m.kind = "list"; m.list = list; m.max = Math.max(0, list.length - 1);
      const nBase = (LISTS[String(p.menu)] || []).length;
      m.fmt = (v) => list[v] ?? (String(p.menu) === WAVEFORM_MENU && v >= nBase ? "Sample " + (v - nBase) : String(v));
      const detail = VALUE_DETAIL[String(p.menu)] || {};
      m.options = list.map((label, v) => ({ v, label, full: detail[v] || label }));
      break;
    }
    case "DTYPE_MIX_FM": m.kind = "toggle"; m.max = 1; m.fmt = (v) => (v === 1 ? "Mix" : "FM"); break;
    case "DTYPE_ON_OFF": m.kind = "toggle"; m.max = 1; m.fmt = (v) => (v === 1 ? "On" : "Off"); break;
    case "DTYPE_NOTE_NAME": m.kind = "list"; m.list = Array.from({ length: 128 }, (_, i) => noteName(i)); m.fmt = noteName; break;
    case "DTYPE_1B16": m.min = 1; m.max = 16; break;
    case "DTYPE_0B15": m.max = 15; break;
    case "DTYPE_0B16": m.max = 16; break;
    case "DTYPE_0B255": m.max = 255; break;
    case "DTYPE_0b1": m.max = 1; m.fmt = (v) => String(v + 1); break;
    case "DTYPE_TARGET_SELECTION_LFO":
    case "DTYPE_TARGET_SELECTION_VELO": {
      // Value = index into the LXR modTargets list. Offer "off" plus the
      // targets of one voice: the velocity's own voice, or the LFO's voi.
      const n = Number(key.match(/(\d)$/)[1]);
      const voice = p.type === "DTYPE_TARGET_SELECTION_VELO" ? n : (state.values["PAR_VOICE_LFO" + n] ?? n);
      m.kind = "list";
      m.options = targetOptions(voice);
      m.max = MT.list.length - 1;
      m.fmt = targetShort;
      break;
    }
    case "DTYPE_VOICE_LFO":
      m.kind = "list"; m.min = 1; m.max = 6;
      m.options = [1, 2, 3, 4, 5, 6].map((v) => ({ v, label: String(v), full: `Voice ${v}` }));
      m.fmt = (v) => String(v);
      break;
    default: break;
  }
  if (m.kind === "list" && !m.options && m.list) m.options = m.list.map((label, v) => ({ v, label }));
  return m;
}

// ---------- display names ----------
// The LXR's long (edit-mode) names, with its 8-character display clipping
// written out. Names that aren't clipped are shown exactly as the LXR has them.
const FULL_NAMES = {
  Frequncy: "Frequency", "Freqcy 1": "Frequency 1", "Freqcy 2": "Frequency 2", Resnance: "Resonance",
  Overdriv: "Overdrive", "Dcy Clsd": "Decay closed", "Dcy Open": "Decay open", RepeatCt: "Repeat count",
  Retriggr: "Retrigger", ClockSnc: "Clock sync", SampleRt: "Sample rate", AudioOut: "Audio out",
  "Vol mod": "Volume mod", DstVoice: "Target voice", DstParam: "Target", MrphVoice: "Morph voice",
};
const FULL_CATS = {
  Oscilltr: "Oscillator", Transnt: "Transient", Individ: "Individual", "Nois/Osc": "Noise/Osc",
  PitchMod: "Pitch mod", "Veloc EG": "Velocity EG",
};
const fullName = (s) => FULL_NAMES[s] ?? s;
const fullCat = (s) => FULL_CATS[s] ?? s;

// ---------- modulation targets (LXR modTargets[], Menu/Cc2Text.c) ----------
const MT = LXR.modTargets;
// A target is named by its block on the voice diagram plus the control name
// ("AEG Decay", "PEG Decay"), so two Decays can't be confused.
const BLOCK_OF = {
  Oscilltr: "OSC", "Veloc EG": "AEG", "Mod EG": "PEG", PitchMod: "PEG", Filter: "FILTER", Transnt: "CLICK",
  FM: "FM", "Mod Osc": "FM", LFO: "LFO", Velocity: "VEL", Noise: "NOISE", "Nois/Osc": "NOISE", Individ: "MORPH",
};
function targetShort(v) {
  const t = MT.list[v];
  if (!t) return String(v);
  if (t.param === "PAR_NONE") return "Off";
  let block = BLOCK_OF[t.cat];
  if (t.cat === "Voice") block = { Overdriv: "DRV", SampleRt: "SP" }[t.long] || "AMP";
  return `${block ?? fullCat(t.cat)} ${fullName(t.long)}`;
}
function targetOptions(voice) {
  const [start, end] = MT.voiceRanges[Math.min(6, Math.max(1, voice)) - 1];
  const opts = [{ v: 0, label: "Off", full: "Off" }];
  for (let i = start; i <= end; i++) {
    const t = MT.list[i];
    // Velocity dst is not a modulation target (firmware maps it to none).
    if (!t || t.param.startsWith("PAR_VEL_DEST")) continue;
    opts.push({ v: i, label: t.short, full: `${fullCat(t.cat)} ${fullName(t.long)}`.trim() });
  }
  return opts;
}
// LFO voi change keeps the same kind of target on the new voice, or "off" if
// that voice has none (getModTargetGapIndex()/getModTargetIdxFromGapIdx()).
function voiceOfTarget(idx) {
  const r = MT.voiceRanges.findIndex(([s, e]) => idx >= s && idx <= e);
  return r < 0 ? 0 : r + 1;
}
function gapIndex(idx) {
  const voice = voiceOfTarget(idx);
  if (!voice) return null;
  const rel = idx - MT.voiceRanges[voice - 1][0];
  const bit = 6 - voice;
  let ctr = 0;
  for (let i = 0; i < MT.gapMap.length; i++) {
    if ((MT.gapMap[i] >> bit) & 1) { if (ctr === rel) return i; ctr++; }
  }
  return null;
}
function targetForVoice(voice, gap) {
  if (gap == null) return 0;
  const bit = 5 - (voice - 1);
  if (!((MT.gapMap[gap] >> bit) & 1)) return 0;
  let ctr = 0;
  for (let i = 0; i < gap; i++) if ((MT.gapMap[i] >> bit) & 1) ctr++;
  return MT.voiceRanges[voice - 1][0] + ctr;
}

// LFO dst / velocity dst over MIDI: 0 = off, n = n-th target of the voice
// (the LFO's voi, or the velocity's own voice). Firmware Session 043.
function dstVoice(key) {
  let m = key.match(/^PAR_VEL_DEST_(\d)$/);
  if (m) return +m[1];
  m = key.match(/^PAR_TARGET_LFO(\d)$/);
  if (m) { const v = state.values["PAR_VOICE_LFO" + m[1]]; return v >= 1 && v <= 6 ? v : +m[1]; }
  return 0;
}
function toMidi(key, v) {
  if (key === "PAR_MORPH") return v >> 1;
  const voice = dstVoice(key);
  if (!voice) return v;
  const [start, end] = MT.voiceRanges[voice - 1];
  return v >= start && v <= end ? v - start + 1 : 0;
}
function fromMidi(key, v) {
  if (key === "PAR_MORPH") return v === 127 ? 255 : v * 2;
  const voice = dstVoice(key);
  if (!voice || v === 0) return v;
  const [start, end] = MT.voiceRanges[voice - 1];
  return start + v - 1 <= end ? start + v - 1 : 0;
}

// ---------- kit (.SND) ----------
// Parameters by kit byte index (raw parameter id).
const KEY_OF_ID = {};
for (const [key, p] of Object.entries(PARAMS)) if (p.id < KIT.length) KEY_OF_ID[p.id] = key;

/** The kit corrections preset_readKitToTemp() applies to a loaded kit. */
function correctKit(raw) {
  const id = KIT.ids;
  if (raw[id.PAR_VOICE_DECIMATION_ALL] === 0) raw[id.PAR_VOICE_DECIMATION_ALL] = 127;
  for (let i = 0; i < 6; i++) {
    if (raw[id.PAR_VEL_DEST_1 + i] >= MT.list.length) raw[id.PAR_VEL_DEST_1 + i] = 0;
    if (raw[id.PAR_TARGET_LFO1 + i] >= MT.list.length) raw[id.PAR_TARGET_LFO1 + i] = 0;
  }
  if (raw[id.PAR_KIT_VERSION] < KIT.fileVersion) {
    if (raw[id.PAR_KIT_VERSION] < 2)
      for (let i = id.PAR_FILTER_TYPE_1; i <= id.PAR_FILTER_TYPE_6; i++) if (raw[i] === 6) raw[i] = 7;
    raw[id.PAR_KIT_VERSION] = KIT.fileVersion;
  }
  return raw;
}
function valuesFromRaw(raw, ids) {
  for (const i of ids || raw.keys()) if (KEY_OF_ID[i]) state.values[KEY_OF_ID[i]] = raw[i];
}
/** Current kit bytes: the cached kit with every value the editor knows on top. */
function currentRaw() {
  const raw = state.kit.raw.slice();
  for (const [i, key] of Object.entries(KEY_OF_ID)) if (state.values[key] != null) raw[i] = state.values[key];
  return raw;
}
/** Parse a .SND file: 8-byte name, then kit bytes (missing ones are 0, as on the LXR). */
function parseSnd(buf) {
  const b = new Uint8Array(buf);
  if (b.length < 9) throw new Error("not an LXR kit file");
  const name = String.fromCharCode(...b.slice(0, 8));
  const raw = Array.from({ length: KIT.length }, (_, i) => b[8 + i] ?? 0);
  return { name, raw: correctKit(raw) };
}
function sndBytes(name, raw) {
  const out = new Uint8Array(8 + KIT.length);
  for (let i = 0; i < 8; i++) out[i] = (name.charCodeAt(i) || 32) & 0xff;
  out.set(raw, 8);
  return out;
}
function download(bytes, filename) {
  const a = el("a", { href: URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" })), download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const fileSafe = (s) => s.trim().replace(/[^\w\-]+/g, "_") || "KIT";

/** Take kit bytes (all, or only `ids`) into the editor; send them if asked. */
function applyKit(raw, { ids = null, send = false } = {}) {
  const list = ids || [...raw.keys()];
  for (const i of list) state.kit.raw[i] = raw[i];
  valuesFromRaw(raw, list);
  controls.forEach((fns) => fns.forEach((fn) => fn()));
  refreshMods();
  save();
  if (send && midi.out) {
    // id order puts each LFO voi before its dst, which the LXR reads with that voi
    for (const i of list) if (KEY_OF_ID[i] && midi.addressable(KEY_OF_ID[i])) midi.send(KEY_OF_ID[i], raw[i]);
  }
}

// ---------- MIDI ----------
const dump = { giveUp: null };

const midi = new LxrMidi(PARAMS, {
  toMidi, fromMidi,
  onKit: (values) => {
    clearTimeout(dump.giveUp); dump.giveUp = null;
    const raw = Array.from({ length: KIT.length }, (_, i) => values[i] ?? state.kit.raw[i]);
    applyKit(raw);
    toast(`Received the kit from the LXR (${values.length} parameters)`);
  },
  onValue: (key, v) => setValue(key, v, { fromDevice: true }),
  onStatus: (kind, text) => {
    if (kind === "ports") { fillPorts(); return; }
    if (kind === "err") toast(text);
    markPorts();
  },
});

// ---------- controls ----------
const controls = new Map();   // key -> [update functions]

function setValue(key, v, { fromDevice = false } = {}) {
  const m = meta(key);
  if (!m) return;
  // Values from the LXR are shown as they are (a wav may point at an imported
  // sample beyond the editor's Samples count); edits here stay in range.
  v = fromDevice ? Math.max(0, Math.min(255, Math.round(v))) : Math.max(m.min, Math.min(m.max, Math.round(v)));
  const prev = state.values[key];
  state.values[key] = v;
  (controls.get(key) || []).forEach((fn) => fn());
  save();
  if (!fromDevice && prev !== v) midi.send(key, v);
  // LFO voi edited here: move dst to the same kind of target on the new voice,
  // as the LXR menu does. (A voi from the LXR arrives with its own dst.)
  const lfo = key.match(/^PAR_VOICE_LFO(\d)$/);
  if (lfo && !fromDevice && prev !== v) {
    const tKey = "PAR_TARGET_LFO" + lfo[1];
    const cur = state.values[tKey];
    if (cur != null && voiceOfTarget(cur) !== v) setValue(tKey, targetForVoice(v, gapIndex(cur)));
  }
  if (MOD_KEYS.test(key) && prev !== v) refreshMods();
}

// ---------- LFO LEDs and modulation markers ----------
// One colour per voice LFO (never green: green marks velocity).
const LFO_COLORS = { 1: "#FF6B35", 2: "#3FA9F5", 3: "#FFD23F", 4: "#B66DFF", 5: "#FF4FA3", 6: "#35E0E0" };
const VEL_COLOR = "#8CC63F";
const MOD_KEYS = /^PAR_(TARGET_LFO|VOICE_LFO|VEL_DEST_|FREQ_LFO|SYNC_LFO)/;
// SYNC_LFO -> cycles per bar (Catalyst lfo_calcPhaseInc()); 0 = free running.
const SYNC_PER_BAR = [0, 0.25, 0.5, 1, 2, 3, 4, 6, 8, 12, 16, 32];
const ASSUMED_BPM = 120;      // the editor doesn't know the LXR's tempo

/** Approximate LFO rate in Hz, or null if the editor doesn't know it yet. */
function lfoHz(n) {
  const sync = state.values["PAR_SYNC_LFO" + n] ?? 0;
  if (sync > 0 && SYNC_PER_BAR[sync]) return (ASSUMED_BPM / 60 / 4) * SYNC_PER_BAR[sync];
  const f = state.values["PAR_FREQ_LFO" + n];
  if (f == null) return null;
  return Math.pow((f + 1) / 128, 3) * 200;   // lfo_setFreq(): ((v+1)/128)^3 * 200 Hz
}

/** Make an element pulse in time with LFO n (capped so fast LFOs stay visible). */
function pulse(elm, n) {
  const hz = lfoHz(n);
  if (!hz) { elm.style.animation = "none"; elm.style.opacity = "0.6"; return; }
  const period = Math.max(0.08, 1 / hz);
  elm.style.opacity = "";
  elm.style.animation = `lfo-pulse ${period.toFixed(3)}s ease-in-out infinite`;
}

/** Re-draw the LFO LED and the coloured dots next to every modulated control. */
function refreshMods() {
  diagram.querySelectorAll(".led").forEach((led) => pulse(led, Number(led.dataset.lfo)));
  diagram.querySelectorAll(".mod-dot").forEach((d) => d.remove());
  const add = (param, color, n, title) => {
    diagram.querySelectorAll(`.ctl[data-key="${param}"] .label .tail`).forEach((lab) => {
      const dot = el("span", { class: "mod-dot", title }, lab);
      dot.style.background = color;
      if (n) pulse(dot, n);
    });
  };
  for (let n = 1; n <= 6; n++) {
    const dst = state.values["PAR_TARGET_LFO" + n];
    const t = dst ? MT.list[dst] : null;
    if (t && t.param !== "PAR_NONE") add(t.param, LFO_COLORS[n], n, `LFO ${n}`);
    const vd = state.values["PAR_VEL_DEST_" + n];
    const vt = vd ? MT.list[vd] : null;
    if (vt && vt.param !== "PAR_NONE") add(vt.param, VEL_COLOR, 0, `Velocity (voice ${n})`);
  }
  // restart all animations together so dots stay in step with their LED
  diagram.querySelectorAll(".led, .mod-dot").forEach((e) => {
    const a = e.style.animation; e.style.animation = "none"; void e.offsetWidth; e.style.animation = a;
  });
}

/** Move a value by delta steps; lists with options step through their entries. */
function stepValue(m, cur, delta) {
  if (!m.options) return cur + delta;
  const opts = m.options;
  let pos = opts.findIndex((o) => o.v >= cur);
  if (pos < 0) pos = opts.length - 1;
  else if (opts[pos].v !== cur && delta > 0) pos -= 1;   // between entries: first step lands on the next one
  pos = Math.max(0, Math.min(opts.length - 1, pos + delta));
  return opts[pos].v;
}

const SVGNS = "http://www.w3.org/2000/svg";
function el(tag, attrs = {}, parent) {
  const e = tag.startsWith("svg:") ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "text") e.textContent = v;
    else if (k === "class") e.setAttribute("class", v);
    else e.setAttribute(k, v);
  }
  if (parent) parent.appendChild(e);
  return e;
}

const ARC = 270, START = 135; // degrees
function arcPath(cx, cy, r, a0, a1) {
  const rad = (a) => (a * Math.PI) / 180;
  const p0 = [cx + r * Math.cos(rad(a0)), cy + r * Math.sin(rad(a0))];
  const p1 = [cx + r * Math.cos(rad(a1)), cy + r * Math.sin(rad(a1))];
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${p0[0].toFixed(2)} ${p0[1].toFixed(2)} A${r} ${r} 0 ${large} 1 ${p1[0].toFixed(2)} ${p1[1].toFixed(2)}`;
}

function attachDrag(target, key, m, stepPx) {
  let startY = 0, startV = 0, dragging = false;
  target.addEventListener("pointerdown", (e) => {
    if (m.disabled || e.button !== 0) return;
    dragging = true; startY = e.clientY;
    const cur = state.values[key];
    startV = cur ?? (m.kind === "knob" ? Math.round((m.min + m.max) / 2) : m.min);
    target.setPointerCapture(e.pointerId);
    target.dataset.dragged = "";
    e.preventDefault();
  });
  target.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const fine = e.shiftKey ? 0.2 : 1;
    const dv = Math.round(((startY - e.clientY) / stepPx) * fine);
    if (dv !== 0) target.dataset.dragged = "1";
    setValue(key, stepValue(meta(key), startV, dv));
  });
  const end = (e) => { if (dragging) { dragging = false; try { target.releasePointerCapture(e.pointerId); } catch (_) {} } };
  target.addEventListener("pointerup", end);
  target.addEventListener("pointercancel", end);
  target.addEventListener("wheel", (e) => {
    if (m.disabled) return;
    e.preventDefault();
    const cur = state.values[key] ?? m.min;
    setValue(key, stepValue(meta(key), cur, (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 10 : 1)));
  }, { passive: false });
  target.addEventListener("keydown", (e) => {
    if (m.disabled) return;
    const cur = state.values[key] ?? m.min;
    const map = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 };
    if (e.key in map) { setValue(key, stepValue(meta(key), cur, map[e.key])); e.preventDefault(); }
    else if (e.key === "Home") { setValue(key, m.min); e.preventDefault(); }
    else if (e.key === "End") { setValue(key, m.max); e.preventDefault(); }
  });
}

function makeControl(name, parent) {
  const key = "PAR_" + name;
  const m = meta(key);
  const wrap = el("div", { class: "ctl", "data-key": "PAR_" + name }, parent);
  if (!m) { wrap.classList.add("disabled"); el("div", { class: "value", text: "?" }, wrap); el("div", { class: "label", text: name }, wrap); return; }
  const valueEl = el("div", { class: "value" }, wrap);
  let widget;
  const title = fullName(m.p.long) + (m.why ? " — " + m.why : "");

  if (m.kind === "knob") {
    widget = el("svg:svg", { class: "knob", viewBox: "0 0 46 46", role: "slider", tabindex: m.disabled ? "-1" : "0",
      "aria-label": m.p.long, "aria-valuemin": m.min, "aria-valuemax": m.max }, wrap);
    el("svg:title", { text: title }, widget);
    el("svg:path", { class: "trk", d: arcPath(23, 23, 19, START, START + ARC) }, widget);
    const val = el("svg:path", { class: "val" }, widget);
    el("svg:circle", { class: "cap", cx: 23, cy: 23, r: 13 }, widget);
    const ptr = el("svg:line", { class: "ptr", x1: 23, y1: 23, x2: 23, y2: 12 }, widget);
    const update = () => {
      const v = state.values[key];
      const known = v != null;
      wrap.classList.toggle("unknown", !known);
      const f = known ? (v - m.min) / (m.max - m.min || 1) : 0;
      const a = START + ARC * f;
      val.setAttribute("d", known && f > 0 ? arcPath(23, 23, 19, START, a) : "");
      ptr.setAttribute("transform", `rotate(${a + 90} 23 23)`);
      ptr.style.display = known ? "" : "none";
      valueEl.textContent = known ? m.fmt(v) : "--";
      widget.setAttribute("aria-valuenow", known ? v : m.min);
      widget.setAttribute("aria-valuetext", known ? m.fmt(v) : "unknown");
    };
    controls.set(key, [...(controls.get(key) || []), update]);
    attachDrag(widget, key, m, Math.max(1.5, 220 / (m.max - m.min + 1)));  // full range in ~220 px
    update();
  } else if (m.kind === "toggle") {
    widget = el("button", { class: "tog", type: "button", title, "aria-label": m.p.long }, wrap);
    const update = () => {
      const v = state.values[key];
      wrap.classList.toggle("unknown", v == null);
      widget.textContent = v == null ? "--" : m.fmt(v);
      widget.classList.toggle("on", v === 1);
      widget.setAttribute("aria-pressed", v === 1 ? "true" : "false");
      valueEl.textContent = "";
    };
    controls.set(key, [...(controls.get(key) || []), update]);
    widget.addEventListener("click", () => { if (!m.disabled) setValue(key, (state.values[key] ?? 0) ? 0 : 1); });
    update();
  } else {
    widget = el("button", { class: "sel", type: "button", title, "aria-label": m.p.long, "aria-haspopup": "listbox" }, wrap);
    const update = () => {
      const v = state.values[key];
      wrap.classList.toggle("unknown", v == null);
      widget.textContent = v == null ? "--" : m.fmt(v);
      valueEl.textContent = "";
    };
    controls.set(key, [...(controls.get(key) || []), update]);
    attachDrag(widget, key, m, 14);
    widget.addEventListener("click", () => {
      if (m.disabled || widget.dataset.dragged === "1") return;
      openMenu(widget, key, meta(key));
    });
    update();
  }
  if (m.disabled) { wrap.classList.add("disabled"); widget.setAttribute("aria-disabled", "true"); }
  // The last word sits in a no-wrap span so modulation dots stay on its line.
  const words = (fullName(m.p.long) || m.p.short || name.toLowerCase()).split(" ");
  const lab = el("div", { class: "label" }, wrap);
  if (words.length > 1) lab.append(words.slice(0, -1).join(" ") + " ");
  el("span", { class: "tail", text: words[words.length - 1] }, lab);
}

// ---------- popup list ----------
let pop = null;
function closeMenu() { if (pop) { pop.remove(); pop = null; } }
function openMenu(anchor, key, m) {
  closeMenu();
  pop = el("div", { class: "menu-pop", role: "listbox", "aria-label": m.p.long }, document.body);
  const cur = state.values[key];
  m.options.forEach((o) => {
    const b = el("button", { type: "button", role: "option", text: o.full || o.label, class: o.v === cur ? "cur" : "" }, pop);
    b.setAttribute("aria-selected", o.v === cur ? "true" : "false");
    b.addEventListener("click", () => { setValue(key, o.v); closeMenu(); anchor.focus(); });
  });
  const r = anchor.getBoundingClientRect();
  pop.style.left = Math.min(r.left, window.innerWidth - pop.offsetWidth - 8) + "px";
  const below = r.bottom + 4;
  pop.style.top = (below + pop.offsetHeight > window.innerHeight ? Math.max(8, r.top - pop.offsetHeight - 4) : below) + "px";
  (pop.querySelector(".cur") || pop.firstChild)?.focus({ preventScroll: true });
  pop.addEventListener("keydown", (e) => {
    const items = [...pop.querySelectorAll("button")];
    const i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { items[Math.min(items.length - 1, i + 1)].focus({ preventScroll: false }); e.preventDefault(); }
    if (e.key === "ArrowUp") { items[Math.max(0, i - 1)].focus(); e.preventDefault(); }
    if (e.key === "Escape") { closeMenu(); anchor.focus(); }
  });
}
document.addEventListener("pointerdown", (e) => { if (pop && !pop.contains(e.target)) closeMenu(); });

// ---------- diagram ----------
const diagram = document.getElementById("diagram");
const wrapEl = document.getElementById("diagram-wrap");

// "id:side" or "id:side+offset": a point on a block edge, offset along it
// from the edge's centre (used where an arrow enters a block off-centre).
function anchor(rects, spec) {
  const [id, rest] = spec.split(":");
  const side = rest[0];
  const off = Number(rest.slice(1) || 0);
  const r = rects[id];
  if (side === "t") return [r.x + r.w / 2 + off, r.y];
  if (side === "b") return [r.x + r.w / 2 + off, r.y + r.h];
  if (side === "l") return [r.x, r.y + r.h / 2 + off];
  return [r.x + r.w, r.y + r.h / 2 + off];
}
function route(a, b, fromSide, toSide) {
  const [x0, y0] = a, [x1, y1] = b;
  const horiz = (s) => s === "l" || s === "r";
  if (horiz(fromSide) && horiz(toSide)) {
    if (Math.abs(y0 - y1) < 1) return [a, b];
    const mx = (x0 + x1) / 2;
    return [a, [mx, y0], [mx, y1], b];
  }
  if (!horiz(fromSide) && !horiz(toSide)) {
    if (Math.abs(x0 - x1) < 1) return [a, b];
    const my = (y0 + y1) / 2;
    return [a, [x0, my], [x1, my], b];
  }
  if (horiz(fromSide)) return [a, [x1, y0], b];
  return [a, [x0, y1], b];
}

function renderVoice(v) {
  for (const k of [...controls.keys()]) if (!TOP_KEYS.includes(k)) controls.delete(k);
  diagram.replaceChildren();
  const rects = {};
  v.blocks.forEach((b) => (rects[b.id] = b));

  const title = el("div", { class: "title" }, diagram);
  el("div", { class: "big", text: v.title }, title);
  el("div", { class: "sub", text: v.sub }, title);
  // Voice Load takes this voice's parameters from a kit file; voice Save
  // writes the whole current kit, so either kit or voice load can read it.
  const vb = el("div", { class: "voice-file" }, title);
  el("button", { class: "btn", type: "button", text: "Load voice", title: `Load ${v.tab} from a kit file (.SND)` }, vb)
    .addEventListener("click", () => pickFile(v));
  el("button", { class: "btn", type: "button", text: "Save voice", title: "Save the kit (.SND) for loading this voice later" }, vb)
    .addEventListener("click", () => download(sndBytes(state.kit.name, currentRaw()), `${fileSafe(state.kit.name)}_${v.key.toUpperCase()}.SND`));

  const svg = el("svg:svg", { class: "wires", viewBox: `0 0 ${CANVAS.w} ${CANVAS.h}`, width: CANVAS.w, height: CANVAS.h }, diagram);
  const defs = el("svg:defs", {}, svg);
  // 14 px head at the 4 px stroke (see layout.js on heads and green edges)
  const mk = el("svg:marker", { id: "arrow", viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "3.5", markerHeight: "3.5", orient: "auto-start-reverse" }, defs);
  el("svg:path", { d: "M0 0 L10 5 L0 10 Z", fill: "#F1F1F2" }, mk);

  // groups (behind blocks)
  const groupLayer = el("svg:g", {}, svg);
  v.groups.forEach((g) => {
    el("svg:rect", { x: g.x, y: g.y, width: g.w, height: g.h, fill: "#8CC63F" }, groupLayer);
    const lab = el("div", { class: "group-label", text: g.label }, diagram);
    lab.style.left = g.lx + "px"; lab.style.top = g.ly + "px";
  });

  // wires
  const wireLayer = el("svg:g", { fill: "none", stroke: "#F1F1F2", "stroke-width": "4", "stroke-linejoin": "miter" }, svg);
  v.wires.forEach((w) => {
    const fs = w.from.split(":")[1], ts = w.to.split(":")[1];
    const pts = route(anchor(rects, w.from), anchor(rects, w.to), fs, ts);
    const attrs = { points: pts.map((p) => p.join(",")).join(" "), "marker-end": "url(#arrow)" };
    if (w.mod) attrs["stroke-dasharray"] = "10 9";
    el("svg:polyline", attrs, wireLayer);
  });
  diagram.appendChild(svg);
  svg.after(...[...diagram.querySelectorAll(".group-label")]);

  // blocks
  v.blocks.forEach((b) => {
    const label = b.lfo ? `LFO ${b.lfo}` : [].concat(b.title).join(" ");
    const blk = el("section", { class: "block" + (b.inGroup ? " in-group" : "") + (b.any ? " any" : ""), "aria-label": label }, diagram);
    Object.assign(blk.style, { left: b.x + "px", top: b.y + "px", width: b.w + "px", height: b.h + "px" });
    const h = el("h2", {}, blk);
    if (b.lfo) h.textContent = `LFO ${b.lfo}`;
    else if (Array.isArray(b.title)) b.title.forEach((line, i) => { if (i) h.append(el("br")); h.append(line); });
    else h.textContent = b.title;
    if (b.lfo) {
      const led = el("span", { class: "led", "data-lfo": b.lfo, title: `LFO ${b.lfo} (pulses at its rate; ${ASSUMED_BPM} BPM assumed when synced)` }, h);
      led.style.background = LFO_COLORS[b.lfo];
    }
    const ctl = el("div", { class: "controls" }, blk);
    b.params.forEach((name) => makeControl(name, ctl));
  });

  // legend, after the diagrams' SIGNALS box
  const L = v.legend;
  const lt = el("div", { class: "legend-title", text: "SIGNALS" }, diagram);
  lt.style.left = L.x + "px"; lt.style.top = L.y - 18 + "px";
  const leg = el("div", { class: "legend" }, diagram);
  leg.style.left = L.x + "px"; leg.style.top = L.y + "px";
  [["MODULATION", true], ["AUDIO", false]].forEach(([txt, dash]) => {
    const row = el("div", { class: "row" }, leg);
    const s = el("svg:svg", { viewBox: "0 0 90 6" }, row);
    el("svg:line", { x1: 0, y1: 3, x2: 90, y2: 3, stroke: "#231F20", "stroke-width": 5, ...(dash ? { "stroke-dasharray": "10 6" } : {}) }, s);
    el("span", { text: txt }, row);
  });
  const hint = el("div", { class: "hint" }, diagram);
  hint.style.left = L.x + "px"; hint.style.top = L.y + 78 + "px";
  hint.innerHTML = "<b>Drag</b> up/down · <b>Shift</b> fine · <b>Wheel</b> · <b>Arrows</b>";

  // LFO colour legend: each dot pulses at its LFO's rate (refreshMods()).
  const lg = el("div", { class: "lfo-legend", "aria-label": "Modulation colours" }, diagram);
  lg.style.left = L.x + "px"; lg.style.top = L.y + 104 + "px";
  for (let n = 1; n <= 6; n++) {
    const item = el("span", { class: "item" }, lg);
    const dot = el("span", { class: "led legend-led", "data-lfo": n }, item);
    dot.style.background = LFO_COLORS[n];
    el("span", { text: `LFO ${n}` }, item);
  }
  const vel = el("span", { class: "item" }, lg);
  el("span", { class: "legend-led" }, vel).style.background = VEL_COLOR;
  el("span", { text: "VELOCITY" }, vel);
  refreshMods();
}

function fit() {
  // Fit the diagram to the window: both the width and the height left below
  // the top bar and tabs, so the whole page shows without browser zoom.
  const availW = wrapEl.clientWidth;
  const top = wrapEl.getBoundingClientRect().top + window.scrollY;
  const availH = window.innerHeight - top - 16;
  const s = Math.max(0.3, Math.min(1, availW / CANVAS.w, availH / CANVAS.h));
  diagram.style.transform = `scale(${s})`;
  diagram.style.marginLeft = Math.max(0, (availW - CANVAS.w * s) / 2) + "px";
  wrapEl.style.height = CANVAS.h * s + "px";
}

// ---------- tabs ----------
const tabsEl = document.getElementById("tabs");
function selectVoice(key) {
  const v = VOICES.find((x) => x.key === key) || VOICES[0];
  state.settings.voice = v.key; save();
  tabsEl.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-selected", t.dataset.key === v.key ? "true" : "false"));
  renderVoice(v);
  fit();
}
VOICES.forEach((v) => {
  const t = el("button", { class: "tab", type: "button", role: "tab", text: v.tab }, tabsEl);
  t.dataset.key = v.key;
  t.addEventListener("click", () => selectVoice(v.key));
});

// ---------- settings bar ----------
const outSel = document.getElementById("midi-out");
const inSel = document.getElementById("midi-in");
const chSel = document.getElementById("midi-ch");
const smpIn = document.getElementById("samples");

for (let c = 1; c <= 16; c++) el("option", { value: c, text: c }, chSel);
chSel.value = state.settings.channel;

function fillPorts() {
  const fill = (sel, ports, saved) => {
    const cur = sel.value || saved;
    sel.replaceChildren(el("option", { value: "", text: "— none —" }));
    ports.forEach((p) => el("option", { value: p.id, text: p.name }, sel));
    const guess = ports.find((p) => /lxr|sonic|potion/i.test(p.name));
    sel.value = ports.some((p) => p.id === cur) ? cur : guess ? guess.id : "";
  };
  fill(outSel, midi.outputs(), state.settings.out);
  fill(inSel, midi.inputs(), state.settings.inp);
  midi.setOutput(outSel.value);
  midi.setInput(inSel.value);
  markPorts();
}
// A port list turns green while its selected port is connected.
function markPorts() {
  outSel.classList.toggle("connected", !!midi.out && midi.out.state !== "disconnected");
  inSel.classList.toggle("connected", !!midi.inp && midi.inp.state !== "disconnected");
}
outSel.addEventListener("change", () => { state.settings.out = outSel.value; save(); midi.setOutput(outSel.value); });
inSel.addEventListener("change", () => { state.settings.inp = inSel.value; save(); midi.setInput(inSel.value); });
chSel.addEventListener("change", () => { state.settings.channel = +chSel.value; midi.channel = +chSel.value; save(); });
smpIn.addEventListener("change", () => {
  state.settings.samples = Math.max(0, Math.min(122, smpIn.value | 0));
  smpIn.value = state.settings.samples; save(); selectVoice(state.settings.voice);
});

// ---------- patch files ----------
const toastEl = document.getElementById("toast");
let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg; toastEl.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
}

document.getElementById("get").addEventListener("click", () => {
  if (!midi.out || !midi.inp) { toast("Select a MIDI output and input first"); return; }
  if (!midi.sysex) { toast("Get all needs SysEx: allow MIDI SysEx for this site, then reload"); return; }
  clearTimeout(dump.giveUp);
  midi.requestKit();
  toast("Requesting kit from the LXR…");
  dump.giveUp = setTimeout(() => {
    dump.giveUp = null;
    toast("No reply: check the MIDI ports and that the LXR firmware has the SysEx kit dump");
  }, 2000);
});

document.getElementById("send-all").addEventListener("click", () => {
  if (!midi.out) { toast("Select a MIDI output first"); return; }
  let n = 0;
  for (const [key, v] of Object.entries(state.values)) {
    if (midi.addressable(key)) { midi.send(key, v); n++; }
  }
  toast(n ? `Sending ${n} parameters` : "No values to send yet");
});

// Kit files: the LXR's .SND format (8-byte name + kit bytes).
document.getElementById("save").addEventListener("click", () => {
  download(sndBytes(state.kit.name, currentRaw()), fileSafe(state.kit.name) + ".SND");
});

// One file input serves the kit Load and every voice's Load.
const fileIn = document.getElementById("file");
let fileTarget = null;          // null = whole kit, else a VOICES entry
function pickFile(target) { fileTarget = target; fileIn.click(); }
document.getElementById("load").addEventListener("click", () => pickFile(null));
fileIn.addEventListener("change", async () => {
  const f = fileIn.files[0]; fileIn.value = "";
  if (!f) return;
  try {
    const kit = parseSnd(await f.arrayBuffer());
    const v = fileTarget;
    if (v) {
      // the voice's own bytes from the file, as the LXR's voice load does
      applyKit(kit.raw, { ids: KIT.voiceMasks[v.voice - 1].filter((i) => i > 0), send: true });
      toast(`${v.tab} loaded from ${kit.name.trim()}` + (midi.out ? ", sending" : ""));
    } else {
      state.kit.name = kit.name;
      applyKit(kit.raw, { send: true });
      toast(`Loaded kit ${kit.name.trim()}` + (midi.out ? ", sending" : ""));
    }
  } catch (e) {
    toast("Could not load: " + e.message);
  }
});

// ---------- start ----------
load();
chSel.value = state.settings.channel;
midi.channel = state.settings.channel;
midi.setInterval(state.settings.interval);
smpIn.value = state.settings.samples;
const globalsEl = document.getElementById("globals");
TOP_KEYS.forEach((k) => makeControl(k.slice(4), globalsEl));
selectVoice(state.settings.voice);
window.addEventListener("resize", fit);
new ResizeObserver(fit).observe(wrapEl);
if (midi.supported) midi.init().then((ok) => ok && fillPorts());
else midi.onStatus("err", "WebMIDI not available — use Chrome or Edge");
