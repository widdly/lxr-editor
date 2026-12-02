# lxr-editor

Browser (WebMIDI) sound editor for the LXR drum synthesizer running Catalyst firmware.
Each voice page is laid out like its signal-flow diagram, with knobs in the blocks.

**Open it: <https://widdly.github.io/lxr-editor/>**

## Requirements

- Chrome or Edge (WebMIDI). Firefox needs a site permission; Safari has no WebMIDI.
- LXR connected over USB MIDI.
- On the LXR (global menu):
  - `ch` (Global MIDI channel) set to 1–16, and the same channel chosen in the editor.
  - `rxf` including **C**, so it accepts the editor's CC/NRPN.
  - `txf` including **C**, so knob and menu edits on the LXR show up in the editor.
