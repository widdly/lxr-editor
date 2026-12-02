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

export class LxrMidi {
  constructor(params, { onValue, onStatus } = {}) {
    this.params = params;
    this.onValue = onValue || (() => {});
    this.onStatus = onStatus || (() => {});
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
      this.access = await navigator.requestMIDIAccess({ sysex: false });
    } catch (e) {
      this.onStatus("err", "MIDI blocked: allow it in site settings, then reload");
      return false;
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

  /** Queue one parameter value (raw 0..127). */
  send(name, value) {
    if (!this.addressable(name)) return;
    this.queue.delete(name);            // move to the back, keep latest value
    this.queue.set(name, value & 0x7f);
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

  /** Ask the LXR for its whole kit (Catalyst NRPN 97, any value). The reply
   *  arrives as ordinary CC/NRPN messages through handleMessage(). */
  requestDump() {
    if (!this.out) return false;
    this.cc(99, 0);
    this.cc(98, 97);
    this.cc(6, 0);
    this.lastWasNrpn = true;
    return true;
  }

  handleMessage(ev) {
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
        if (name) this.onValue(name, d2);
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
    if (name) this.onValue(name, d2);
  }
}
