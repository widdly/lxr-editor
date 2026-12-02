// Voice page layouts, drawn after the LXR voice diagrams (LxrVoices.pdf).
// Coordinates are in a 1440 x 860 design space; the page scales to fit.
// Blocks list firmware parameter names (PAR_* without the prefix) in the
// order the LXR menu shows them. Wires: solid = audio, dashed = modulation.
//
// Grid: every left-to-right arrow spans GAP, every vertical arrow spans VGAP,
// and blocks sit in fixed rows and columns, like the diagrams.
//
// Arrowheads and green edges: an arrow entering a green group crosses its
// edge PAD before the block, so the 14 px head sits wholly inside the green
// with room behind it. Where an arrow leaves a group sideways, that side uses
// PAD_EXIT so the edge falls well before the head.

const GAP = 36;          // horizontal gap between chained blocks (arrow length)
const VGAP = 64;         // vertical gap between stacked blocks (arrow length)
const H1 = 130;          // block height, one row of controls (two-line labels)
const H2 = 220;          // block height, two rows
const PAD = 26;          // green group padding around its blocks
const PAD_EXIT = 8;      // group side an arrow leaves through
const W = (n) => n * 66 + 20;   // block width for n controls (62 px cell + 4 px gap)
const W_ANY = 92;        // velocity ANY PARAMETER box (one control, two-line title)

// rows
const ROW = 452;                         // main signal row
const ROW_UP = ROW - VGAP - H1;          // 258: blocks feeding down into the main row
const ROW_UP2 = ROW_UP - VGAP - H1;      // 64
const ROW_DOWN = ROW + H1 + VGAP;        // 646

// MOD group: VEL -> its ANY PARAMETER box side by side, PEG below VEL
const X_MOD = 34;
const X_VELANY = X_MOD + W(2) + GAP;
const MOD_RIGHT = X_VELANY + W_ANY + PAD;

// main row, left to right
const X_OSC = MOD_RIGHT + GAP;
const X_FIL = X_OSC + W(3) + GAP;
const X_AMP = X_FIL + W(4) + GAP;
const X_DRV = X_AMP + W(3) + GAP;
const X_SP = X_DRV + W(1) + GAP;        // MIX group ends at 1438
const MIX_GROUP = { x: X_AMP - PAD, y: ROW - PAD, w: X_SP + W(1) + PAD - (X_AMP - PAD), h: H1 + 2 * PAD };

// LFO and its ANY VOICE / ANY PARAMETER box (voi, dst) just below it
const LFO_ANY_Y = ROW - PAD - 32 - H1;
const LFO_Y = LFO_ANY_Y - 28 - H2;

// Legend (SIGNALS + LFO colours) sits under the MIX column on every page.
const LEGEND = { x: X_AMP, y: ROW_DOWN + 4 };

function lfo(n) {
  return [
    { id: "lfo", title: "LFO", lfo: n, x: X_MOD, y: LFO_Y, w: W(3), h: H2,
      params: [`FREQ_LFO${n}`, `SYNC_LFO${n}`, `AMOUNT_LFO${n}`, `WAVE_LFO${n}`, `RETRIGGER_LFO${n}`, `OFFSET_LFO${n}`] },
    { id: "lfoany", title: ["ANY VOICE", "ANY PARAMETER"], any: true, x: X_MOD + W(3) / 2 - W(2) / 2, y: LFO_ANY_Y, w: W(2), h: H1,
      params: [`VOICE_LFO${n}`, `TARGET_LFO${n}`] },
  ];
}

function modGroup(n, withPeg) {
  const bottom = withPeg ? ROW_DOWN + H1 + PAD : ROW + H1 + PAD;
  return {
    group: { x: X_MOD - PAD, y: ROW - PAD, w: MOD_RIGHT - (X_MOD - PAD), h: bottom - (ROW - PAD), label: "MOD", lx: X_MOD - PAD, ly: bottom + 6 },
    blocks: [
      { id: "vel", title: "VEL", x: X_MOD, y: ROW, w: W(2), h: H1, inGroup: true, params: [`VELO_MOD_AMT_${n}`, `VOLUME_MOD_ON_OFF${n}`] },
      { id: "velany", title: ["ANY", "PARAMETER"], any: true, x: X_VELANY, y: ROW, w: W_ANY, h: H1, inGroup: true, params: [`VEL_DEST_${n}`] },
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

// Main row shared by every voice: OSC -> FILTER -> AMP -> DRV -> SP, CLICK
// into FILTER from below.
const filterBlock = (n) => ({ id: "filter", title: "FILTER", x: X_FIL, y: ROW, w: W(4), h: H1,
  params: [`FILTER_FREQ_${n}`, `RESO_${n}`, `FILTER_TYPE_${n}`, `FILTER_DRIVE_${n}`] });
const clickBlock = (n) => ({ id: "click", title: "CLICK", x: X_FIL + W(4) / 2 - W(3) / 2, y: ROW_DOWN, w: W(3), h: H1,
  params: [`TRANS${n}_WAVE`, `TRANS${n}_VOL`, `TRANS${n}_FREQ`] });
const mainWires = [
  { from: "lfo:b", to: "lfoany:t", mod: true },
  { from: "osc:r", to: "filter:l" },
  { from: "click:t", to: "filter:b" },
  { from: "filter:r", to: "amp:l" },
  { from: "amp:r", to: "drv:l" },
  { from: "drv:r", to: "sp:l" },
];
// AEG sits over AMP; a 4-control AEG is wider, so its arrow enters AMP off-centre.
const aegBlock = (params) => ({ id: "aeg", title: "AEG", x: X_AMP, y: ROW_UP, w: W(params.length), h: H1, params });
const aegWire = (params) => ({ from: "aeg:b", to: `amp:t+${W(params.length) / 2 - W(3) / 2}`, mod: true });

function drumVoice(n) {
  const fmX = X_OSC + W(3) / 2 - W(2) / 2;   // FM column centred over OSC
  const mod = modGroup(n, true);
  const aeg = [`VELOA${n}`, `VELOD${n}`, `VOL_SLOPE${n}`];
  return {
    title: "DRUM", sub: `VOICE ${n}`, legend: LEGEND,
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
      filterBlock(n),
      aegBlock(aeg),
      clickBlock(n),
      ...mixBlocks(n, `DRIVE${n}`),
    ],
    wires: [
      ...mainWires,
      ...mod.wires,
      { from: "fmosc:b", to: "fmamp:t" },
      { from: "fmamp:b", to: "osc:t", mod: true },
      { from: "fmamp:r", to: "filter:t" },
      { from: "peg:r", to: "osc:b", mod: true },
      aegWire(aeg),
    ],
  };
}

function snareVoice() {
  const n = 4;
  const noiseX = X_OSC + W(3) / 2 - W(2) / 2;   // NOISE centred over OSC
  const mod = modGroup(n, true);
  const aeg = [`VELOA${n}`, `VELOD${n}`, `REPEAT${n}`, `VOL_SLOPE${n}`];
  const gx = X_OSC - PAD;
  return {
    title: "SNARE", sub: "VOICE 4", legend: LEGEND,
    groups: [
      // OSC -> FILTER leaves through the right side: narrow padding there
      { x: gx, y: ROW_UP - PAD, w: X_OSC + W(3) + PAD_EXIT - gx, h: ROW + H1 + PAD - (ROW_UP - PAD), label: "OSC", lx: gx, ly: ROW_UP - PAD - 34 },
      mod.group,
      mixGroup,
    ],
    blocks: [
      ...lfo(n),
      { id: "noise", title: "NOISE", x: noiseX, y: ROW_UP, w: W(2), h: H1, inGroup: true, params: ["NOISE_FREQ1", "MIX1"] },
      { id: "osc", title: "OSC", x: X_OSC, y: ROW, w: W(3), h: H1, inGroup: true, params: [`COARSE${n}`, `FINE${n}`, "OSC_WAVE_SNARE"] },
      ...mod.blocks,
      filterBlock(n),
      aegBlock(aeg),
      clickBlock(n),
      ...mixBlocks(n, "SNARE_DISTORTION"),
    ],
    wires: [
      ...mainWires,
      ...mod.wires,
      { from: "noise:r", to: "filter:t" },
      { from: "peg:r", to: "osc:b", mod: true },
      aegWire(aeg),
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
  const osc2X = X_OSC + W(3) + GAP;
  const mod = modGroup(n, false);
  return {
    title: cym ? "CLAP/CYM" : "HIHAT", sub: cym ? "VOICE 5" : "VOICE 6-7", legend: LEGEND,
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
      filterBlock(n),
      aegBlock(aeg),
      clickBlock(n),
      ...mixBlocks(n, cym ? "CYMBAL_DISTORTION" : "HAT_DISTORTION"),
    ],
    wires: [
      ...mainWires,
      ...mod.wires,
      { from: "osc1:b", to: "osc:t", mod: true },
      { from: "osc2:b", to: "osc:t", mod: true },
      aegWire(aeg),
    ],
  };
}

// voice: 1-based LXR voice number (hihat = 6) used for per-voice load/save.
export const VOICES = [
  { key: "d1", tab: "Drum 1", voice: 1, ...drumVoice(1) },
  { key: "d2", tab: "Drum 2", voice: 2, ...drumVoice(2) },
  { key: "d3", tab: "Drum 3", voice: 3, ...drumVoice(3) },
  { key: "sn", tab: "Snare", voice: 4, ...snareVoice() },
  { key: "cy", tab: "Clap/Cym", voice: 5, ...metalVoice("cym") },
  { key: "hh", tab: "Hihat", voice: 6, ...metalVoice("hh") },
];

export const CANVAS = { w: 1440, h: 860 };
