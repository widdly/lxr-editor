// WebMIDI transport for the LXR (Catalyst firmware), Global MIDI channel only.
//
// Send: one queued parameter per tick (default every 3 ms). Repeated edits of a
// parameter before it is sent keep only the latest value, so a knob sweep can't
// flood the LXR front panel (every received CC makes it redraw its display).
// Addressing follows MIDI_TABLE.md: CC when mapped, else NRPN as
// CC99 = 0, CC98 = n, CC6 = value (the same framing the LXR transmits).
//
// Receive: the LXR sends menu/knob edits as the same CC/NRPN messages when its
// txf includes C. Those are decoded back to parameter names.
//
// Values are kept in the LXR's stored domain (the bytes of a .SND kit file).
// toMidi()/fromMidi() convert the few parameters whose MIDI value differs
// (LFO dst and velocity dst travel voice-relative, MIDI_TABLE.md).
//
// Kit dump (Catalyst Session 043): SysEx request F0 7D 4C 58 52 01 F7; the
// reply F0 7D 4C 58 52 02 <ver> <count hi,lo> <count x value hi,lo> <checksum> F7
// carries the kit's raw parameter values and is passed to onKit(values).
const SYSEX_HEADER = [0xf0, 0x7d, 0x4c, 0x58, 0x52];

export class LxrMidi {
  constructor(params, { onValue, onStatus, onKit, toMidi, fromMidi } = {}) {
    this.params = params;
    this.onValue = onValue || (() => {});
    this.onStatus = onStatus || (() => {});
    this.onKit = onKit || (() => {});
    this.toMidi = toMidi || ((name, v) => v);
    this.fromMidi = fromMidi || ((name, v) => v);
    this.sysex = false;        // SysEx permission granted
    this.access = null;
    this.out = null;
    this.inp = null;
    this.channel = 1;          // Global MIDI channel, 1..16
    this.intervalMs = 3;
    this.queue = new Map();    // name -> value, insertion ordered
    this.timer = null;
    this.lastWasNrpn = false;  // for the CC100/101 = 127 guard
    this.rxNrpn = { msb: null, lsb: null };
    this.byCc = new Map();
    this.byNrpn = new Map();
    for (const [name, p] of Object.entries(params)) {
      if (p.cc != null) this.byCc.set(p.cc, name);
      else if (p.nrpn != null) this.byNrpn.set(p.nrpn, name);
    }
    // In the LXR's ¢ RX-filter modes, Drum 1 filter frq (normally Global CC38)
    // is transmitted as NRPN 96 instead. The LXR never sends CC38 as a
    // data-entry LSB, so CC38 is always the parameter.
    this.byNrpn.set(96, "PAR_FILTER_FREQ_1");
    this.handleMessage = this.handleMessage.bind(this);
  }

  get supported() { return typeof navigator !== "undefined" && "requestMIDIAccess" in navigator; }

  async init() {
    if (!this.supported) { this.onStatus("err", "WebMIDI not available in this browser"); return false; }
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: true });
      this.sysex = true;
    } catch (e) {
      // SysEx refused: CC/NRPN editing still works, Get all doesn't.
      try {
        this.access = await navigator.requestMIDIAccess({ sysex: false });
      } catch (e2) {
        this.onStatus("err", "MIDI blocked: allow it in site settings, then reload");
        return false;
      }
    }
    this.access.onstatechange = () => this.onStatus("ports");
    this.onStatus("ports");
    return true;
  }

  outputs() { return this.access ? [...this.access.outputs.values()] : []; }
  inputs() { return this.access ? [...this.access.inputs.values()] : []; }

  setOutput(id) {
    this.out = this.outputs().find((o) => o.id === id) || null;
    this.lastWasNrpn = false;
    this.report();
  }

  setInput(id) {
    if (this.inp) this.inp.onmidimessage = null;
    this.inp = this.inputs().find((i) => i.id === id) || null;
    if (this.inp) this.inp.onmidimessage = this.handleMessage;
    this.rxNrpn = { msb: null, lsb: null };
    this.report();
  }

  report() {
    if (this.out) this.onStatus("ok", `Out: ${this.out.name}${this.inp ? " · In: " + this.inp.name : ""}`);
    else this.onStatus("none", "No MIDI output selected");
  }

  addressable(name) {
    const p = this.params[name];
    return !!p && !p.excluded && (p.cc != null || p.nrpn != null);
  }

  /** Queue one parameter value (stored domain; converted when it is sent). */
  send(name, value) {
    if (!this.addressable(name)) return;
    this.queue.delete(name);            // move to the back, keep latest value
    this.queue.set(name, value);
    this.startPump();
  }

  get pending() { return this.queue.size; }

  startPump() {
    if (this.timer || !this.out) return;
    this.timer = setInterval(() => this.pump(), this.intervalMs);
  }

  setInterval(ms) {
    this.intervalMs = Math.max(1, ms | 0);
    if (this.timer) { clearInterval(this.timer); this.timer = null; this.startPump(); }
  }

  pump() {
    if (!this.out || this.queue.size === 0) {
      clearInterval(this.timer); this.timer = null; return;
    }
    const [name, value] = this.queue.entries().next().value;
    this.queue.delete(name);
    this.emit(name, value);
  }

  cc(num, val) {
    this.out.send([0xb0 | ((this.channel - 1) & 0x0f), num & 0x7f, val & 0x7f]);
  }

  emit(name, value) {
    const p = this.params[name];
    value = this.toMidi(name, value) & 0x7f;
    if (p.cc != null) {
      // Firmware rule: CC100/101 = 127 right after an NRPN data entry is an
      // RPN-null deselect, not Snare/Cymbal pan. Close the window first.
      if ((p.cc === 100 || p.cc === 101) && value === 127 && this.lastWasNrpn) this.cc(99, 0);
      this.cc(p.cc, value);
      this.lastWasNrpn = false;
    } else {
      this.cc(99, 0);
      this.cc(98, p.nrpn);
      this.cc(6, value);
      this.lastWasNrpn = true;
    }
  }

  /** Ask the LXR for its whole kit (SysEx). The reply goes to onKit(). */
  requestKit() {
    if (!this.out || !this.sysex) return false;
    this.out.send([...SYSEX_HEADER, 0x01, 0xf7]);
    return true;
  }

  /** Decode a kit dump reply; null if it isn't one or is damaged. */
  static parseKit(d) {
    if (d.length < 12 || SYSEX_HEADER.some((b, i) => d[i] !== b) || d[5] !== 0x02 || d[d.length - 1] !== 0xf7) return null;
    const count = (d[7] << 7) | d[8];
    if (d.length !== 9 + 2 * count + 2) return null;
    let sum = 0;
    for (let i = 6; i < d.length - 2; i++) sum += d[i];
    if ((sum & 0x7f) !== d[d.length - 2]) return null;
    const values = new Array(count);
    for (let i = 0; i < count; i++) values[i] = ((d[9 + 2 * i] << 7) | d[10 + 2 * i]) & 0xff;
    return { version: d[6], values };
  }

  handleMessage(ev) {
    if (ev.data[0] === 0xf0) {
      const kit = LxrMidi.parseKit(ev.data);
      if (kit) this.onKit(kit.values);
      return;
    }
    const [status, d1, d2] = ev.data;
    if ((status & 0xf0) !== 0xb0) return;
    if ((status & 0x0f) !== ((this.channel - 1) & 0x0f)) return;
    const afterDataEntry = this.rxAfterDataEntry;
    this.rxAfterDataEntry = false;
    if (d1 === 99) { this.rxNrpn.msb = d2; return; }
    if (d1 === 98) { this.rxNrpn.lsb = d2; return; }
    if (d1 === 6) {
      if (this.rxNrpn.msb === 0 && this.rxNrpn.lsb != null) {
        const name = this.byNrpn.get(this.rxNrpn.lsb);
        if (name) this.onValue(name, this.fromMidi(name, d2));
      }
      this.rxAfterDataEntry = true;
      return;
    }
    // RPN null (CC100/101 = 127) only directly after a data entry, as in the firmware.
    if ((d1 === 100 || d1 === 101) && d2 === 127 && afterDataEntry) {
      this.rxNrpn = { msb: null, lsb: null };
      return;
    }
    const name = this.byCc.get(d1);
    if (name) this.onValue(name, this.fromMidi(name, d2));
  }
}
