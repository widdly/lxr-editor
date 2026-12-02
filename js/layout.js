// Voice page layouts, drawn after the LXR voice diagrams (LxrVoices.pdf).
// Coordinates are in a 1440 x 860 design space; the page scales to fit.
// Blocks list firmware parameter names (PAR_* without the prefix) in the
// order the LXR menu shows them. Wires: solid = audio, dashed = modulation.

const W = (n) => n * 64 + 20;   // block width for n controls
const H1 = 128;                 // block height, one row of controls
const H2 = 214;                 // block height, two rows

function lfo(n) {
  return { id: "lfo", title: "LFO", x: 40, y: 40, w: W(4), h: H2,
    params: [`FREQ_LFO${n}`, `SYNC_LFO${n}`, `AMOUNT_LFO${n}`, `WAVE_LFO${n}`,
             `RETRIGGER_LFO${n}`, `OFFSET_LFO${n}`, `VOICE_LFO${n}`, `TARGET_LFO${n}`] };
}
const ANY = { id: "any", title: "ANY PARAMETER", x: 84, y: 300, w: 188, h: 54, static: true };

function mixGroup(v) {
  return {
    group: { x: 920, y: 412, w: 496, h: 176, label: "MIX", lx: 1200, ly: 376, drip: true },
    blocks: [
      { id: "amp", title: "AMP", x: 940, y: 432, w: W(3), h: H1, inGroup: true, params: [`VOL${v.n}`, `PAN${v.n}`, `AUDIO_OUT${v.n}`] },
      { id: "drv", title: "DRV", x: 1176, y: 432, w: W(1), h: H1, inGroup: true, params: [v.dist] },
      { id: "sp", title: "SP", x: 1304, y: 432, w: W(1), h: H1, inGroup: true, params: [`VOICE_DECIMATION${v.n}`] },
      { id: "pattern", title: "PATTERN", x: 1278, y: 640, w: 120, h: H1, inGroup: true, params: ["TRACK_LENGTH"] },
    ],
  };
}

function click(n, x, y) {
  return { id: "click", title: "CLICK", x, y, w: W(3), h: H1, params: [`TRANS${n}_WAVE`, `TRANS${n}_VOL`, `TRANS${n}_FREQ`] };
}

function drumVoice(n) {
  const mix = mixGroup({ n, dist: `DRIVE${n}` });
  return {
    title: "DRUM", sub: `VOICE ${n}`, legend: { x: 640, y: 700 },
    groups: [
      { x: 360, y: 52, w: W(2) + 40, h: 330, label: "FM", lx: 360, ly: 16 },
      { x: 52, y: 412, w: W(3) + 40, h: 370, label: "MOD", lx: 52, ly: 790 },
      mix.group,
    ],
    blocks: [
      lfo(n), ANY,
      { id: "fmosc", title: "OSC", x: 380, y: 72, w: W(2), h: H1, inGroup: true, params: [`FM_FREQ${n}`, `MOD_WAVE_DRUM${n}`] },
      { id: "fmamp", title: "AMP", x: 380, y: 234, w: W(2), h: H1, inGroup: true, params: [`FMAMNT${n}`, `MIX_MOD_${n}`] },
      { id: "vel", title: "VEL", x: 72, y: 432, w: W(3), h: H1, inGroup: true, params: [`VEL_DEST_${n}`, `VELO_MOD_AMT_${n}`, `VOLUME_MOD_ON_OFF${n}`] },
      { id: "peg", title: "PEG", x: 72, y: 634, w: W(3), h: H1, inGroup: true, params: [`MOD_EG${n}`, `PITCH_SLOPE${n}`, `MODAMNT${n}`] },
      { id: "osc", title: "OSC", x: 400, y: 432, w: W(3), h: H1, params: [`COARSE${n}`, `FINE${n}`, `OSC_WAVE_DRUM${n}`] },
      { id: "filter", title: "FILTER", x: 640, y: 432, w: W(4), h: H1, params: [`FILTER_FREQ_${n}`, `RESO_${n}`, `FILTER_TYPE_${n}`, `FILTER_DRIVE_${n}`] },
      { id: "aeg", title: "AEG", x: 940, y: 208, w: W(3), h: H1, params: [`VELOA${n}`, `VELOD${n}`, `VOL_SLOPE${n}`] },
      click(n, 940, 640),
      ...mix.blocks,
    ],
    wires: [
      { from: "lfo:b", to: "any:t", mod: true },
      { from: "vel:t", to: "any:b", mod: true },
      { from: "fmosc:b", to: "fmamp:t" },
      { from: "fmamp:b", to: "osc:t", mod: true, via: "h" },
      { from: "fmamp:r", to: "filter:t", via: "hv" },
      { from: "peg:r", to: "osc:b", mod: true, via: "hv" },
      { from: "osc:r", to: "filter:l" },
      { from: "filter:r", to: "amp:l" },
      { from: "aeg:b", to: "amp:t", mod: true },
      { from: "click:t", to: "amp:b" },
      { from: "amp:r", to: "drv:l" },
      { from: "drv:r", to: "sp:l" },
    ],
  };
}

function snareVoice() {
  const n = 4;
  const mix = mixGroup({ n, dist: "SNARE_DISTORTION" });
  return {
    title: "SNARE", sub: "VOICE 4", legend: { x: 640, y: 700 },
    groups: [
      { x: 360, y: 168, w: W(3) + 40, h: 410, label: "OSC", lx: 360, ly: 132 },
      { x: 52, y: 412, w: W(3) + 40, h: 370, label: "MOD", lx: 52, ly: 790 },
      mix.group,
    ],
    blocks: [
      lfo(n), ANY,
      { id: "noise", title: "NOISE", x: 380, y: 188, w: W(2), h: H1, inGroup: true, params: ["NOISE_FREQ1", "MIX1"] },
      { id: "osc", title: "OSC", x: 380, y: 432, w: W(3), h: H1, inGroup: true, params: [`COARSE${n}`, `FINE${n}`, "OSC_WAVE_SNARE"] },
      { id: "vel", title: "VEL", x: 72, y: 432, w: W(3), h: H1, inGroup: true, params: [`VEL_DEST_${n}`, `VELO_MOD_AMT_${n}`, `VOLUME_MOD_ON_OFF${n}`] },
      { id: "peg", title: "PEG", x: 72, y: 634, w: W(3), h: H1, inGroup: true, params: [`MOD_EG${n}`, `PITCH_SLOPE${n}`, `MODAMNT${n}`] },
      { id: "filter", title: "FILTER", x: 640, y: 188, w: W(4), h: H1, params: [`FILTER_FREQ_${n}`, `RESO_${n}`, `FILTER_TYPE_${n}`, `FILTER_DRIVE_${n}`] },
      { id: "aeg", title: "AEG", x: 1000, y: 188, w: W(4), h: H1, params: [`VELOA${n}`, `VELOD${n}`, `REPEAT${n}`, `VOL_SLOPE${n}`] },
      click(n, 940, 640),
      ...mix.blocks,
    ],
    wires: [
      { from: "lfo:b", to: "any:t", mod: true },
      { from: "vel:t", to: "any:b", mod: true },
      { from: "noise:r", to: "filter:l" },
      { from: "filter:b", to: "amp:l", via: "vh" },
      { from: "osc:r", to: "amp:l" },
      { from: "peg:r", to: "osc:b", mod: true, via: "hv" },
      { from: "aeg:b", to: "amp:t", mod: true, via: "vh2" },
      { from: "click:t", to: "amp:b" },
      { from: "amp:r", to: "drv:l" },
      { from: "drv:r", to: "sp:l" },
    ],
  };
}

function metalVoice(kind) {
  const cym = kind === "cym";
  const n = cym ? 5 : 6;
  const mix = mixGroup({ n, dist: cym ? "CYMBAL_DISTORTION" : "HAT_DISTORTION" });
  const fm = cym
    ? [["MOD_OSC_F1_CYM", "MOD_OSC_GAIN1_CYM", "WAVE2_CYM"], ["MOD_OSC_F2_CYM", "MOD_OSC_GAIN2_CYM", "WAVE3_CYM"]]
    : [["MOD_OSC_F1", "MOD_OSC_GAIN1", "WAVE2_HH"], ["MOD_OSC_F2", "MOD_OSC_GAIN2", "WAVE3_HH"]];
  const aeg = cym
    ? [`VELOA${n}`, `VELOD${n}`, `REPEAT${n}`, `VOL_SLOPE${n}`]
    : ["VELOA6", "VELOD6_CLOSED", "VELOD6_OPEN", "VOL_SLOPE6"];
  return {
    title: cym ? "CLAP/CYM" : "HIHAT", sub: cym ? "VOICE 5" : "VOICE 6-7", legend: { x: 380, y: 700 },
    groups: [
      { x: 360, y: 168, w: 2 * W(3) + 60, h: 172, label: "FM", lx: 360, ly: 132 },
      mix.group,
    ],
    blocks: [
      lfo(n), ANY,
      { id: "mod", title: "MOD", x: 72, y: 432, w: W(3), h: H1, params: [`VEL_DEST_${n}`, `VELO_MOD_AMT_${n}`, `VOLUME_MOD_ON_OFF${n}`] },
      { id: "osc1", title: "OSC1", x: 380, y: 188, w: W(3), h: H1, inGroup: true, params: fm[0] },
      { id: "osc2", title: "OSC2", x: 612, y: 188, w: W(3), h: H1, inGroup: true, params: fm[1] },
      { id: "osc", title: "OSC", x: 400, y: 432, w: W(3), h: H1, params: [`COARSE${n}`, `FINE${n}`, cym ? "WAVE1_CYM" : "WAVE1_HH"] },
      { id: "filter", title: "FILTER", x: 640, y: 432, w: W(4), h: H1, params: [`FILTER_FREQ_${n}`, `RESO_${n}`, `FILTER_TYPE_${n}`, `FILTER_DRIVE_${n}`] },
      { id: "aeg", title: "AEG", x: 1000, y: 188, w: W(4), h: H1, params: aeg },
      click(n, 660, 640),
      ...mix.blocks,
    ],
    wires: [
      { from: "lfo:b", to: "any:t", mod: true },
      { from: "mod:t", to: "any:b", mod: true },
      { from: "osc1:b", to: "osc:t", mod: true },
      { from: "osc2:b", to: "osc:t", mod: true, via: "vh3" },
      { from: "osc:r", to: "filter:l" },
      { from: "click:t", to: "filter:b" },
      { from: "filter:r", to: "amp:l" },
      { from: "aeg:b", to: "amp:t", mod: true, via: "vh2" },
      { from: "amp:r", to: "drv:l" },
      { from: "drv:r", to: "sp:l" },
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
