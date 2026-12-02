# lxr-editor

Browser (WebMIDI) editor for the LXR drum synthesizer running Catalyst firmware.

## Requirements

- Chrome or Edge (WebMIDI).
- LXR connected over USB MIDI.
- On the LXR: Global MIDI channel set (1–16), `rxf` including **C**, and `txf` including **C** for knob feedback.

## Run locally

WebMIDI needs `https://` or `localhost`:

```
python -m http.server 8000
```

then open <http://localhost:8000/>.

## Hosting

GitHub Pages: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.
