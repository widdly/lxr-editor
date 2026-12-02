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
- Lists (`wav`, `typ`, `snc`…) open on click; drag or wheel also steps them.
- **Samples**: number of imported samples on the LXR, so `wav` lists them as `s0`, `s1`…
- **Get** reads every voice's values from the LXR (needs the Catalyst kit dump, NRPN 97, on the
  `midi-kit-dump` firmware branch). Values show `--` until set here or received.
- **Send all** sends every value the editor knows. **Save**/**Load** use patch files on your computer.
- LFO `dst` and velocity `dst` list the targets of one voice, named as on the LXR. Changing
  LFO `voi` moves `dst` to the same kind of target on the new voice, as the LXR menu does.
  Velocity `dst` is not offered as a target. These need the `midi-kit-dump` firmware (Session 042):
  stock Catalyst stores them from MIDI but does not apply them.
- Greyed out: `len` (no MIDI address). Set it on the LXR.

Sending is paced (one parameter every 3 ms, latest value wins), so knob sweeps and Send all
don't flood the LXR's front panel.

## Run locally

WebMIDI needs `https://` or `localhost`:

```
python -m http.server 8000
```

then open <http://localhost:8000/>.

## Parameter data

`js/params.js` is generated from the Catalyst source (menu labels, value lists, CC/NRPN tables):

```
python -I tools/gen_params.py <path-to-catalyst-repo> js/params.js
```

## Hosting

GitHub Pages: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.
