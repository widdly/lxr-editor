// Voice page layouts, drawn after the LXR voice diagrams (LxrVoices.pdf).
// Coordinates are in a 1440 x 860 design space; the page scales to fit.
// Blocks list firmware parameter names (PAR_* without the prefix) in the
// order the LXR menu shows them. Wires: solid = audio, dashed = modulation.
//
// Grid: every left-to-right arrow spans GAP, every vertical arrow spans VGAP,
// and blocks sit in fixed rows and columns, like the diagrams.

const GAP = 36;          // horizontal gap between chained blocks (arrow length)
const VGAP = 64;         // vertical gap between stacked blocks (arrow length)
const H1 = 130;          // block height, one row of controls (two-line labels)
const H2 = 220;          // block height, two rows
const PAD = 20;          // green group padding around its blocks
const W = (n) => n * 66 + 20;   // block width for n controls (62 px cell + 4 px gap)
const W_ANY = 96;        // velocity ANY PARAMETER box (one control, two-line title)

// rows
const ROW = 452;                         // main signal row
const ROW_UP = ROW - VGAP - H1;          // 252: blocks feeding down into the main row
const ROW_UP2 = ROW_UP - VGAP - H1;      // 52
const ROW_DOWN = ROW + H1 + VGAP;        // 652

// MOD group: VEL -> its ANY PARAMETER box side by side, PEG below VEL
const X_MOD = 40;
const X_VELANY = X_MOD + W(2) + GAP;
const MOD_RIGHT = X_VELANY + W_ANY + PAD;

// main row, left to right
const X_OSC = MOD_RIGHT + GAP;                     // 380
const X_FIL = X_OSC + W(3) + GAP;                  // 634
const X_AMP = X_FIL + W(4) + GAP;                  // 954
const X_DRV = X_AMP + W(3) + GAP;                  // 1208
const X_SP = X_DRV + W(1) + GAP;                   // 1330
const MIX_GROUP = { x: X_AMP - PAD, y: ROW - PAD, w: X_SP + W(1) + PAD - (X_AMP - PAD), h: H1 + 2 * PAD };

// LFO and its ANY PARAMETER box (voi, dst) just below it, above the MOD group
const LFO_ANY_Y = ROW - PAD - 32 - H1;             // 270
const LFO_Y = LFO_ANY_Y - 28 - H2;                 // 22

function lfo(n) {
  return [
    { id: "lfo", title: "LFO", lfo: n, x: X_MOD, y: LFO_Y, w: W(3), h: H2,
      params: [`FREQ_LFO${n}`, `SYNC_LFO${n}`, `AMOUNT_LFO${n}`, `WAVE_LFO${n}`, `RETRIGGER_LFO${n}`, `OFFSET_LFO${n}`] },
    { id: "lfoany", title: "ANY PARAMETER", any: true, x: X_MOD + W(3) / 2 - W(2) / 2, y: LFO_ANY_Y, w: W(2), h: H1,
      params: [`VOICE_LFO${n}`, `TARGET_LFO${n}`] },
  ];
}

function modGroup(n, withPeg) {
  const bottom = withPeg ? ROW_DOWN + H1 + PAD : ROW + H1 + PAD;
  return {
    group: { x: X_MOD - PAD, y: ROW - PAD, w: MOD_RIGHT - (X_MOD - PAD), h: bottom - (ROW - PAD), label: "MOD", lx: X_MOD - PAD, ly: bottom + 6 },
    blocks: [
      { id: "vel", title: "VEL", x: X_MOD, y: ROW, w: W(2), h: H1, inGroup: true, params: [`VELO_MOD_AMT_${n}`, `VOLUME_MOD_ON_OFF${n}`] },
      { id: "velany", title: "ANY PARAMETER", any: true, x: X_VELANY, y: ROW, w: W_ANY, h: H1, inGroup: true, params: [`VEL_DEST_${n}`] },
      ...(withPeg ? [{ id: "peg", title: "PEG", x: X_MOD, y: ROW_DOWN, w: W(3), h: H1, inGroup: true, params: [`MOD_EG${n}`, `PITCH_SLOPE${n}`, `MODAMNT${n}`] }] : []),
    ],
    wires: [{ from: "vel:r", to: "velany:l", mod: true }],
  };
}

function mixBlocks(n, dist) {
  return [
    { id: "amp", title: "AMP", x: X_AMP, y: ROW, w: W(3), h: H1, inGroup: true, params: [`VOL${n}`, `PAN${n}`, `AUDIO_OUT${n}`] },
    { id: "drv", title: "DRV", x: X_DRV, y: ROW, w: W(1), h: H1, inGroup: true, params: [dist] },
    { id: "sp", title: "SP", x: X_SP, y: ROW, w: W(1), h: H1, inGroup: true, params: [`VOICE_DECIMATION${n}`] },
  ];
}
const mixGroup = { ...MIX_GROUP, label: "MIX", lx: X_DRV, ly: MIX_GROUP.y - 34 };
const commonWires = [
  { from: "lfo:b", to: "lfoany:t", mod: true },
  { from: "amp:r", to: "drv:l" },
  { from: "drv:r", to: "sp:l" },
];

const clickParams = (n) => [`TRANS${n}_WAVE`, `TRANS${n}_VOL`, `TRANS${n}_FREQ`];
// Drum and snare: CLICK feeds AMP from below, centred like the diagrams.
const clickUnderAmp = (n) => ({ id: "click", title: "CLICK", x: X_AMP, y: ROW_DOWN, w: W(3), h: H1, params: clickParams(n) });

function drumVoice(n) {
  const fmX = X_OSC + W(3) / 2 - W(2) / 2;   // FM column centred over OSC
  const mod = modGroup(n, true);
  return {
    title: "DRUM", sub: `VOICE ${n}`, legend: { x: 560, y: 690 },
    groups: [
      { x: fmX - PAD, y: ROW_UP2 - PAD, w: W(2) + 2 * PAD, h: ROW_UP + H1 + PAD - (ROW_UP2 - PAD), label: "FM", lx: fmX - PAD, ly: ROW_UP2 - PAD - 34 },
      mod.group,
      mixGroup,
    ],
    blocks: [
      ...lfo(n),
      { id: "fmosc", title: "OSC", x: fmX, y: ROW_UP2, w: W(2), h: H1, inGroup: true, params: [`FM_FREQ${n}`, `MOD_WAVE_DRUM${n}`] },
      { id: "fmamp", title: "AMP", x: fmX, y: ROW_UP, w: W(2), h: H1, inGroup: true, params: [`FMAMNT${n}`, `MIX_MOD_${n}`] },
      ...mod.blocks,
      { id: "osc", title: "OSC", x: X_OSC, y: ROW, w: W(3), h: H1, params: [`COARSE${n}`, `FINE${n}`, `OSC_WAVE_DRUM${n}`] },
      { id: "filter", title: "FILTER", x: X_FIL, y: ROW, w: W(4), h: H1, params: [`FILTER_FREQ_${n}`, `RESO_${n}`, `FILTER_TYPE_${n}`, `FILTER_DRIVE_${n}`] },
      { id: "aeg", title: "AEG", x: X_AMP, y: ROW_UP, w: W(3), h: H1, params: [`VELOA${n}`, `VELOD${n}`, `VOL_SLOPE${n}`] },
      clickUnderAmp(n),
      ...mixBlocks(n, `DRIVE${n}`),
    ],
    wires: [
      ...commonWires,
      ...mod.wires,
      { from: "fmosc:b", to: "fmamp:t" },
      { from: "fmamp:b", to: "osc:t", mod: true },
      { from: "fmamp:r", to: "filter:t" },
      { from: "peg:r", to: "osc:b", mod: true },
      { from: "osc:r", to: "filter:l" },
      { from: "filter:r", to: "amp:l" },
      { from: "aeg:b", to: "amp:t", mod: true },
      { from: "click:t", to: "amp:b" },
    ],
  };
}

function snareVoice() {
  const n = 4;
  const noiseX = X_FIL - GAP - W(2);          // NOISE -> FILTER spans one GAP
  const aegShift = W(4) / 2 - W(3) / 2;        // AEG W(4) starts at AMP's left edge
  const mod = modGroup(n, true);
  return {
    title: "SNARE", sub: "VOICE 4", legend: { x: 560, y: 690 },
    groups: [
      { x: X_OSC - PAD, y: ROW_UP - PAD, w: W(3) + 2 * PAD, h: ROW + H1 + PAD - (ROW_UP - PAD), label: "OSC", lx: X_OSC - PAD, ly: ROW_UP - PAD - 34 },
      mod.group,
      mixGroup,
    ],
    blocks: [
      ...lfo(n),
      { id: "noise", title: "NOISE", x: noiseX, y: ROW_UP, w: W(2), h: H1, inGroup: true, params: ["NOISE_FREQ1", "MIX1"] },
      { id: "osc", title: "OSC", x: X_OSC, y: ROW, w: W(3), h: H1, inGroup: true, params: [`COARSE${n}`, `FINE${n}`, "OSC_WAVE_SNARE"] },
      ...mod.blocks,
      { id: "filter", title: "FILTER", x: X_FIL, y: ROW_UP, w: W(4), h: H1, params: [`FILTER_FREQ_${n}`, `RESO_${n}`, `FILTER_TYPE_${n}`, `FILTER_DRIVE_${n}`] },
      { id: "aeg", title: "AEG", x: X_AMP, y: ROW_UP, w: W(4), h: H1, params: [`VELOA${n}`, `VELOD${n}`, `REPEAT${n}`, `VOL_SLOPE${n}`] },
      clickUnderAmp(n),
      ...mixBlocks(n, "SNARE_DISTORTION"),
    ],
    wires: [
      ...commonWires,
      ...mod.wires,
      { from: "noise:r", to: "filter:l" },
      { from: "filter:b", to: "amp:l" },
      { from: "osc:r", to: "amp:l" },
      { from: "peg:r", to: "osc:b", mod: true },
      { from: "aeg:b", to: `amp:t+${aegShift}`, mod: true },
      { from: "click:t", to: "amp:b" },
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
  const mod = modGroup(n, false);
  return {
    title: cym ? "CLAP/CYM" : "HIHAT", sub: cym ? "VOICE 5" : "VOICE 6-7", legend: { x: 40, y: 690 },
    groups: [
      { x: X_OSC - PAD, y: ROW_UP - PAD, w: osc2X + W(3) + PAD - (X_OSC - PAD), h: H1 + 2 * PAD, label: "FM", lx: X_OSC - PAD, ly: ROW_UP - PAD - 34 },
      mod.group,
      mixGroup,
    ],
    blocks: [
      ...lfo(n),
      ...mod.blocks,
      { id: "osc1", title: "OSC1", x: X_OSC, y: ROW_UP, w: W(3), h: H1, inGroup: true, params: fm[0] },
      { id: "osc2", title: "OSC2", x: osc2X, y: ROW_UP, w: W(3), h: H1, inGroup: true, params: fm[1] },
      { id: "osc", title: "OSC", x: X_OSC, y: ROW, w: W(3), h: H1, params: [`COARSE${n}`, `FINE${n}`, cym ? "WAVE1_CYM" : "WAVE1_HH"] },
      { id: "filter", title: "FILTER", x: X_FIL, y: ROW, w: W(4), h: H1, params: [`FILTER_FREQ_${n}`, `RESO_${n}`, `FILTER_TYPE_${n}`, `FILTER_DRIVE_${n}`] },
      { id: "aeg", title: "AEG", x: X_AMP, y: ROW_UP, w: W(4), h: H1, params: aeg },
      { id: "click", title: "CLICK", x: X_FIL + W(4) / 2 - W(3) / 2, y: ROW_DOWN, w: W(3), h: H1, params: clickParams(n) },
      ...mixBlocks(n, cym ? "CYMBAL_DISTORTION" : "HAT_DISTORTION"),
    ],
    wires: [
      ...commonWires,
      ...mod.wires,
      { from: "osc1:b", to: "osc:t", mod: true },
      { from: "osc2:b", to: "osc:t", mod: true },
      { from: "osc:r", to: "filter:l" },
      { from: "click:t", to: "filter:b" },
      { from: "filter:r", to: "amp:l" },
      { from: "aeg:b", to: `amp:t+${aegShift}`, mod: true },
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
