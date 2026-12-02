// Voice page layouts, drawn after the LXR voice diagrams (LxrVoices.pdf).
// Coordinates are in a 1440 x 860 design space; the page scales to fit.
// Blocks list firmware parameter names (PAR_* without the prefix) in the
// order the LXR menu shows them. Wires: solid = audio, dashed = modulation.
//
// Grid: every left-to-right arrow spans GAP, every vertical arrow spans VGAP,
// and blocks sit in fixed rows and columns, like the diagrams.

const GAP = 48;          // horizontal gap between chained blocks (arrow length)
const VGAP = 80;         // vertical gap between stacked blocks (arrow length)
const H1 = 120;          // block height, one row of controls
const H2 = 206;          // block height, two rows
const PAD = 20;          // green group padding around its blocks
const W = (n) => n * 64 + 20;   // block width for n controls

// rows
const ROW = 452;                         // main signal row
const ROW_UP = ROW - VGAP - H1;          // 252: blocks feeding down into the main row
const ROW_UP2 = ROW_UP - VGAP - H1;      // 52
const ROW_DOWN = ROW + H1 + VGAP;        // 652

// columns (main row, left to right)
const X_MOD = 72;                                  // VEL / PEG / MOD column
const X_OSC = X_MOD + W(3) + PAD + GAP;            // 352: one GAP right of the MOD group
const X_FIL = X_OSC + W(3) + GAP;                  // 612
const X_AMP = X_FIL + W(4) + GAP;                  // 936
const X_DRV = X_AMP + W(3) + GAP;                  // 1196
const X_SP = X_DRV + W(1) + GAP;                   // 1328
const MIX_GROUP = { x: X_AMP - PAD, y: ROW - PAD, w: X_SP + W(1) + PAD - (X_AMP - PAD), h: H1 + 2 * PAD };

const ANY_H = 54;
const ANY = { id: "any", title: "ANY PARAMETER", x: X_MOD + W(3) / 2 - 94, y: ROW - VGAP - ANY_H, w: 188, h: ANY_H, static: true };

function lfo(n) {
  return { id: "lfo", title: "LFO", x: X_MOD + W(3) / 2 - W(4) / 2, y: ANY.y - VGAP - H2, w: W(4), h: H2,
    params: [`FREQ_LFO${n}`, `SYNC_LFO${n}`, `AMOUNT_LFO${n}`, `WAVE_LFO${n}`,
             `RETRIGGER_LFO${n}`, `OFFSET_LFO${n}`, `VOICE_LFO${n}`, `TARGET_LFO${n}`] };
}

function mixBlocks(n, dist) {
  return [
    { id: "amp", title: "AMP", x: X_AMP, y: ROW, w: W(3), h: H1, inGroup: true, params: [`VOL${n}`, `PAN${n}`, `AUDIO_OUT${n}`] },
    { id: "drv", title: "DRV", x: X_DRV, y: ROW, w: W(1), h: H1, inGroup: true, params: [dist] },
    { id: "sp", title: "SP", x: X_SP, y: ROW, w: W(1), h: H1, inGroup: true, params: [`VOICE_DECIMATION${n}`] },
  ];
}
const mixGroup = { ...MIX_GROUP, label: "MIX", lx: X_DRV, ly: MIX_GROUP.y - 34, drip: true };
const mixWires = [
  { from: "amp:r", to: "drv:l" },
  { from: "drv:r", to: "sp:l" },
];

const clickParams = (n) => [`TRANS${n}_WAVE`, `TRANS${n}_VOL`, `TRANS${n}_FREQ`];
// Drum and snare: CLICK feeds AMP from below. It sits right of AMP's centre so
// its arrow is a standard VGAP and the MIX drips have the space under AMP's left.
const CLICK_SHIFT = 60;
const clickUnderAmp = (n) => ({ id: "click", title: "CLICK", x: X_AMP + CLICK_SHIFT, y: ROW_DOWN, w: W(3), h: H1, params: clickParams(n) });

function velPeg(n) {
  return [
    { id: "vel", title: "VEL", x: X_MOD, y: ROW, w: W(3), h: H1, inGroup: true, params: [`VEL_DEST_${n}`, `VELO_MOD_AMT_${n}`, `VOLUME_MOD_ON_OFF${n}`] },
    { id: "peg", title: "PEG", x: X_MOD, y: ROW_DOWN, w: W(3), h: H1, inGroup: true, params: [`MOD_EG${n}`, `PITCH_SLOPE${n}`, `MODAMNT${n}`] },
  ];
}
const modGroup = { x: X_MOD - PAD, y: ROW - PAD, w: W(3) + 2 * PAD, h: ROW_DOWN + H1 + PAD - (ROW - PAD), label: "MOD", lx: X_MOD - PAD, ly: ROW_DOWN + H1 + PAD + 6 };

function drumVoice(n) {
  const fmX = X_OSC + W(3) / 2 - W(2) / 2;   // FM column centred over OSC
  return {
    title: "DRUM", sub: `VOICE ${n}`, legend: { x: 520, y: 690 },
    groups: [
      { x: fmX - PAD, y: ROW_UP2 - PAD, w: W(2) + 2 * PAD, h: ROW_UP + H1 + PAD - (ROW_UP2 - PAD), label: "FM", lx: fmX - PAD, ly: ROW_UP2 - PAD - 34 },
      modGroup,
      mixGroup,
    ],
    blocks: [
      lfo(n), ANY,
      { id: "fmosc", title: "OSC", x: fmX, y: ROW_UP2, w: W(2), h: H1, inGroup: true, params: [`FM_FREQ${n}`, `MOD_WAVE_DRUM${n}`] },
      { id: "fmamp", title: "AMP", x: fmX, y: ROW_UP, w: W(2), h: H1, inGroup: true, params: [`FMAMNT${n}`, `MIX_MOD_${n}`] },
      ...velPeg(n),
      { id: "osc", title: "OSC", x: X_OSC, y: ROW, w: W(3), h: H1, params: [`COARSE${n}`, `FINE${n}`, `OSC_WAVE_DRUM${n}`] },
      { id: "filter", title: "FILTER", x: X_FIL, y: ROW, w: W(4), h: H1, params: [`FILTER_FREQ_${n}`, `RESO_${n}`, `FILTER_TYPE_${n}`, `FILTER_DRIVE_${n}`] },
      { id: "aeg", title: "AEG", x: X_AMP, y: ROW_UP, w: W(3), h: H1, params: [`VELOA${n}`, `VELOD${n}`, `VOL_SLOPE${n}`] },
      clickUnderAmp(n),
      ...mixBlocks(n, `DRIVE${n}`),
    ],
    wires: [
      { from: "lfo:b", to: "any:t", mod: true },
      { from: "vel:t", to: "any:b", mod: true },
      { from: "fmosc:b", to: "fmamp:t" },
      { from: "fmamp:b", to: "osc:t", mod: true },
      { from: "fmamp:r", to: "filter:t" },
      { from: "peg:r", to: "osc:b", mod: true },
      { from: "osc:r", to: "filter:l" },
      { from: "filter:r", to: "amp:l" },
      { from: "aeg:b", to: "amp:t", mod: true },
      { from: "click:t", to: `amp:b+${CLICK_SHIFT}` },
      ...mixWires,
    ],
  };
}

function snareVoice() {
  const n = 4;
  const noiseX = X_FIL - GAP - W(2);          // NOISE -> FILTER spans one GAP
  const aegShift = W(4) / 2 - W(3) / 2;        // AEG W(4) starts at AMP's left edge
  return {
    title: "SNARE", sub: "VOICE 4", legend: { x: 520, y: 690 },
    groups: [
      { x: X_OSC - PAD, y: ROW_UP - PAD, w: W(3) + 2 * PAD, h: ROW + H1 + PAD - (ROW_UP - PAD), label: "OSC", lx: X_OSC - PAD, ly: ROW_UP - PAD - 34 },
      modGroup,
      mixGroup,
    ],
    blocks: [
      lfo(n), ANY,
      { id: "noise", title: "NOISE", x: noiseX, y: ROW_UP, w: W(2), h: H1, inGroup: true, params: ["NOISE_FREQ1", "MIX1"] },
      { id: "osc", title: "OSC", x: X_OSC, y: ROW, w: W(3), h: H1, inGroup: true, params: [`COARSE${n}`, `FINE${n}`, "OSC_WAVE_SNARE"] },
      ...velPeg(n),
      { id: "filter", title: "FILTER", x: X_FIL, y: ROW_UP, w: W(4), h: H1, params: [`FILTER_FREQ_${n}`, `RESO_${n}`, `FILTER_TYPE_${n}`, `FILTER_DRIVE_${n}`] },
      { id: "aeg", title: "AEG", x: X_AMP, y: ROW_UP, w: W(4), h: H1, params: [`VELOA${n}`, `VELOD${n}`, `REPEAT${n}`, `VOL_SLOPE${n}`] },
      clickUnderAmp(n),
      ...mixBlocks(n, "SNARE_DISTORTION"),
    ],
    wires: [
      { from: "lfo:b", to: "any:t", mod: true },
      { from: "vel:t", to: "any:b", mod: true },
      { from: "noise:r", to: "filter:l" },
      { from: "filter:b", to: "amp:l" },
      { from: "osc:r", to: "amp:l" },
      { from: "peg:r", to: "osc:b", mod: true },
      { from: "aeg:b", to: `amp:t+${aegShift}`, mod: true },
      { from: "click:t", to: `amp:b+${CLICK_SHIFT}` },
      ...mixWires,
    ],
  };
}

function metalVoice(kind) {
  const cym = kind === "cym";
  const n = cym ? 5 : 6;
  const fm = cym
    ? [["MOD_OSC_F1_CYM", "MOD_OSC_GAIN1_CYM", "WAVE2_CYM"], ["MOD_OSC_F2_CYM", "MOD_OSC_GAIN2_CYM", "WAVE3_CYM"]]
    : [["MOD_OSC_F1", "MOD_OSC_GAIN1", "WAVE2_HH"], ["MOD_OSC_F2", "MOD_OSC_GAIN2", "WAVE3_HH"]];
  const aeg = cym
    ? [`VELOA${n}`, `VELOD${n}`, `REPEAT${n}`, `VOL_SLOPE${n}`]
    : ["VELOA6", "VELOD6_CLOSED", "VELOD6_OPEN", "VOL_SLOPE6"];
  const aegShift = W(4) / 2 - W(3) / 2;
  const osc2X = X_OSC + W(3) + GAP;
  return {
    title: cym ? "CLAP/CYM" : "HIHAT", sub: cym ? "VOICE 5" : "VOICE 6-7", legend: { x: 340, y: 690 },
    groups: [
      { x: X_OSC - PAD, y: ROW_UP - PAD, w: osc2X + W(3) + PAD - (X_OSC - PAD), h: H1 + 2 * PAD, label: "FM", lx: X_OSC - PAD, ly: ROW_UP - PAD - 34 },
      mixGroup,
    ],
    blocks: [
      lfo(n), ANY,
      { id: "mod", title: "MOD", x: X_MOD, y: ROW, w: W(3), h: H1, params: [`VEL_DEST_${n}`, `VELO_MOD_AMT_${n}`, `VOLUME_MOD_ON_OFF${n}`] },
      { id: "osc1", title: "OSC1", x: X_OSC, y: ROW_UP, w: W(3), h: H1, inGroup: true, params: fm[0] },
      { id: "osc2", title: "OSC2", x: osc2X, y: ROW_UP, w: W(3), h: H1, inGroup: true, params: fm[1] },
      { id: "osc", title: "OSC", x: X_OSC, y: ROW, w: W(3), h: H1, params: [`COARSE${n}`, `FINE${n}`, cym ? "WAVE1_CYM" : "WAVE1_HH"] },
      { id: "filter", title: "FILTER", x: X_FIL, y: ROW, w: W(4), h: H1, params: [`FILTER_FREQ_${n}`, `RESO_${n}`, `FILTER_TYPE_${n}`, `FILTER_DRIVE_${n}`] },
      { id: "aeg", title: "AEG", x: X_AMP, y: ROW_UP, w: W(4), h: H1, params: aeg },
      { id: "click", title: "CLICK", x: X_FIL + W(4) / 2 - W(3) / 2, y: ROW_DOWN, w: W(3), h: H1, params: clickParams(n) },
      ...mixBlocks(n, cym ? "CYMBAL_DISTORTION" : "HAT_DISTORTION"),
    ],
    wires: [
      { from: "lfo:b", to: "any:t", mod: true },
      { from: "mod:t", to: "any:b", mod: true },
      { from: "osc1:b", to: "osc:t", mod: true },
      { from: "osc2:b", to: "osc:t", mod: true },
      { from: "osc:r", to: "filter:l" },
      { from: "click:t", to: "filter:b" },
      { from: "filter:r", to: "amp:l" },
      { from: "aeg:b", to: `amp:t+${aegShift}`, mod: true },
      ...mixWires,
    ],
  };
}

export const VOICES = [
  { key: "d1", tab: "Drum 1", ...drumVoice(1) },
  { key: "d2", tab: "Drum 2", ...drumVoice(2) },
  { key: "d3", tab: "Drum 3", ...drumVoice(3) },
  { key: "sn", tab: "Snare", ...snareVoice() },
  { key: "cy", tab: "Clap/Cym", ...metalVoice("cym") },
  { key: "hh", tab: "Hihat", ...metalVoice("hh") },
];

export const CANVAS = { w: 1440, h: 860 };
// Where the MIX drips may fall: from the group's bottom edge, left of CLICK
// (drum/snare) and above it.
export const MIX_DRIPS = { x: MIX_GROUP.x, y: MIX_GROUP.y + MIX_GROUP.h, clickLeft: X_AMP + CLICK_SHIFT, clickTop: ROW_DOWN };
