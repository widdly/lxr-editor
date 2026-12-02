# lxr-editor

Browser (WebMIDI) sound editor for the LXR drum synthesizer running Catalyst firmware.
Each voice page is laid out like its signal-flow diagram, with knobs in the blocks.

## Requirements

- Chrome or Edge (WebMIDI). Firefox needs a site permission; Safari has no WebMIDI.
- LXR connected over USB MIDI.
- On the LXR (global menu):
  - `ch` (Global MIDI channel) set to 1–16, and the same channel chosen in the editor.
  - `rxf` including **C**, so it accepts the editor's CC/NRPN.
  - `txf` including **C**, so knob and menu edits on the LXR show up in the editor.

## Use

- **Drag** a knob up/down, **Shift**-drag for fine steps, **wheel**, or **arrow keys** when focused.
- Lists (Waveform, Type, Clock sync…) open on click; drag or wheel also steps them.
- **Samples**: number of imported samples on the LXR, so Waveform lists them as Sample 0, Sample 1…
- **Sample rate** and **Morph** (top bar) are the LXR's global sample rate (Global CC115, saved in
  the kit) and global morph (CC1 on the Global channel; not part of the kit).
- The editor starts with the LXR's first preset kit (`P000.SND`).
- **Get all** reads the whole kit from the LXR with a SysEx request (`F0 7D 4C 58 52 01 F7`;
  needs the `midi-kit-dump` firmware, Session 043, and SysEx allowed for the page).
- **Send all** sends every value the editor has.
- **Save**/**Load** use the LXR's own kit files (`.SND`: 8-byte name, then the kit's parameter
  bytes). Kit bytes the editor has no control for (envelope position 1–6, kit version) are kept from
  the last Load or Get all and written back on Save. Loading applies the same corrections as the
  LXR. To load a saved kit on the LXR, name it `Pnnn.SND` on the SD card.
- **Load voice** / **Save voice** (each voice page): Load voice takes only that voice's parameters
  from a kit file, like the LXR's voice load. Save voice saves the whole current kit, named after
  the voice, so it can be loaded as a kit or a voice.
- **Any voice any parameter** (LFO) and **Any parameter** (VEL): Target lists the targets of
  one voice (the LFO's Target voice, or the velocity's own voice). Changing Target voice moves
  Target to the same kind of target on the new voice, as the LXR menu does. A velocity Target is
  not offered as a target. Over MIDI, Target is sent as the n-th target of its voice (0 = off),
  which needs the `midi-kit-dump` firmware (Session 043).

Sending is paced (one parameter every 3 ms, latest value wins), so knob sweeps and Send all
don't flood the LXR's front panel.

## Run locally

WebMIDI needs `https://` or `localhost`:

```
python -m http.server 8000
```

then open <http://localhost:8000/>.

## Testing without an LXR

`tools/mock-lxr.html` (served like the editor, e.g. <http://localhost:8000/tools/mock-lxr.html>)
runs the editor against a simulated LXR: it answers Get all, stores what the editor sends, and
`window.mock.tx(id, value)` in the browser console sends a value from the "LXR".

## Parameter data

`js/params.js` is generated from the Catalyst source (menu labels, value lists, CC/NRPN tables):

```
python -I tools/gen_params.py <path-to-catalyst-repo> js/params.js
```

## Hosting

GitHub Pages: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.
