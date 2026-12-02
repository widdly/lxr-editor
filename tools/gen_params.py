#!/usr/bin/env python3
"""Generate js/params.js for the LXR editor from the Catalyst firmware source.

Usage:  python -I tools/gen_params.py <path-to-catalyst-repo> [out.js]

Everything the editor knows about a parameter comes from the firmware:
  front/LxrAvr/Parameters.h            PAR_* enum (raw parameter ids)
  front/LxrAvr/Menu/menu.c             parameter_dtypes[] (value type, list id)
                                       valueNames[] (TEXT_* -> short/long label)
  front/LxrAvr/Menu/menu.h             TEXT_/SHORT_/LONG_ enums
  front/LxrAvr/Menu/MenuText.h         value lists (filterTypes, waveformNames...)
                                       shortNames[] / longNames[] strings
  front/LxrAvr/Menu/menuPages.h        which TEXT_ label each PAR_ uses
  mainboard/.../MIDI/GlobalMidiParser.c  Global CC and NRPN receive tables
  front/LxrAvr/Preset/presetManager.c  per-voice kit masks, FILE_VERSION
  SD_CARD/P000.SND                     default kit
"""
import json
import os
import re
import sys

DEFINES = {}  # every #if/#ifdef symbol not listed here evaluates false


def read(path):
    with open(path, encoding="latin-1") as f:
        return f.read()


def strip_comments(s):
    """Remove // and /* */ comments, leaving string and char literals intact."""
    out, i, n = [], 0, len(s)
    while i < n:
        c = s[i]
        if c in "\"'":
            j = i + 1
            while j < n and s[j] != c:
                j += 2 if s[j] == "\\" else 1
            out.append(s[i:j + 1])
            i = j + 1
        elif s.startswith("//", i):
            j = s.find("\n", i)
            i = n if j < 0 else j
        elif s.startswith("/*", i):
            j = s.find("*/", i + 2)
            out.append(" ")
            i = n if j < 0 else j + 2
        else:
            out.append(c)
            i += 1
    return "".join(out)


def preprocess(s):
    """Drop #if/#ifdef/#else branches that are false; keep the rest."""
    out = []
    stack = []  # per open #if: [parent_active, branch_taken, active]
    def active():
        return stack[-1][2] if stack else True
    for line in s.splitlines():
        t = line.strip()
        m = re.match(r"#\s*(ifdef|ifndef|if)\b\s*(.*)", t)
        if m:
            kind, expr = m.group(1), re.sub(r"//.*|/\*.*", "", m.group(2)).strip()
            if kind == "ifdef":
                val = expr in DEFINES
            elif kind == "ifndef":
                val = expr not in DEFINES
            elif re.fullmatch(r"\d+", expr):
                val = int(expr) != 0
            else:
                val = bool(DEFINES.get(expr, 0))
            parent = active()
            stack.append([parent, val, parent and val])
            continue
        if re.match(r"#\s*else\b", t):
            parent, taken, _ = stack[-1]
            stack[-1] = [parent, True, parent and not taken]
            continue
        if re.match(r"#\s*endif\b", t):
            stack.pop()
            continue
        if active():
            out.append(line)
    return "\n".join(out)


def parse_enum(src, enum_name):
    """Return {NAME: value} for `enum enum_name { ... }`."""
    src = strip_comments(preprocess(src))
    m = re.search(r"enum\s+" + enum_name + r"\s*\{(.*?)\}", src, flags=re.S)
    if not m:
        raise SystemExit("enum %s not found" % enum_name)
    vals, nxt = {}, 0
    for item in m.group(1).split(","):
        item = item.strip()
        if not item:
            continue
        if "=" in item:
            name, expr = [x.strip() for x in item.split("=", 1)]
            expr = expr.strip("() ")
            if re.fullmatch(r"-?\d+", expr):
                v = int(expr)
            elif re.fullmatch(r"0x[0-9a-fA-F]+", expr):
                v = int(expr, 16)
            elif expr in vals:
                v = vals[expr]
            else:
                mm = re.fullmatch(r"(\w+)\s*([+-])\s*(\d+)", expr)
                if not mm or mm.group(1) not in vals:
                    raise SystemExit("cannot evaluate %s = %s" % (name, expr))
                v = vals[mm.group(1)] + (int(mm.group(3)) * (1 if mm.group(2) == "+" else -1))
        else:
            name, v = item, nxt
        vals[name] = v
        nxt = v + 1
    return vals


def parse_string_rows(src, array_name):
    """Return the string rows of `const char array_name[][N] PROGMEM = {...}`."""
    src = preprocess(src)
    m = re.search(r"const\s+char\s+" + array_name + r"\s*\[\]\s*\[\d+\]\s*PROGMEM\s*=\s*\{(.*?)\n\s*\}\s*;",
                  src, flags=re.S)
    if not m:
        raise SystemExit("array %s not found" % array_name)
    body = strip_comments(m.group(1))
    rows = re.findall(r"\{\s*(\"(?:[^\"\\]|\\.)*\"|\d+)\s*\}", body)
    out = []
    for r in rows:
        out.append(int(r) if r.isdigit() else bytes(r[1:-1], "latin-1").decode("unicode_escape"))
    return out


def parse_list(src, array_name):
    rows = parse_string_rows(src, array_name)
    count, names = rows[0], rows[1:]
    return [n.strip() for n in names[:count]]


def main():
    repo = sys.argv[1]
    out_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "..", "js", "params.js")
    avr = os.path.join(repo, "front", "LxrAvr")
    params_h = read(os.path.join(avr, "Parameters.h"))
    menu_c = read(os.path.join(avr, "Menu", "menu.c"))
    menu_h = read(os.path.join(avr, "Menu", "menu.h"))
    text_h = read(os.path.join(avr, "Menu", "MenuText.h"))
    pages_h = read(os.path.join(avr, "Menu", "menuPages.h"))
    gmp_c = read(os.path.join(repo, "mainboard", "LxrStm32", "src", "MIDI", "GlobalMidiParser.c"))

    par = parse_enum(params_h, "ParamEnums")
    par_by_index = {}
    for name, v in par.items():
        if name.startswith("PAR_") and v not in par_by_index:
            par_by_index[v] = name
    dtypes = parse_enum(menu_h, "Datatypes")
    dtype_name = {v: k for k, v in dtypes.items()}
    menu_ids = {k: int(v) for k, v in re.findall(r"#define\s+(MENU_\w+)\s+(\d+)", text_h)}

    # parameter_dtypes[] : one element per PAR index
    m = re.search(r"parameter_dtypes\s*\[\s*NUM_PARAMS\s*\]\s*=\s*\{(.*?)\n\s*\}\s*;", preprocess(menu_c), flags=re.S)
    elems = [e.strip() for e in strip_comments(m.group(1)).split(",") if e.strip()]
    if len(elems) != par["NUM_PARAMS"]:
        raise SystemExit("parameter_dtypes has %d entries, NUM_PARAMS is %d" % (len(elems), par["NUM_PARAMS"]))
    ptype = {}
    for idx, e in enumerate(elems):
        d = re.search(r"(DTYPE_\w+)", e).group(1)
        mm = re.search(r"\((MENU_\w+)\s*<<\s*4\)", e)
        ptype[idx] = (d, menu_ids[mm.group(1)] if mm else None)

    # value lists, keyed by MENU_ id (mirrors getMaxEntriesForMenu()/getMenuItemNameForValue())
    list_arrays = {
        "MENU_FILTER": "filterTypes", "MENU_WAVEFORM": "waveformNames", "MENU_AUDIO_OUT": "outputNames",
        "MENU_ROLL_RATES": "rollRateNames", "MENU_SYNC_RATES": "syncRateNames", "MENU_LFO_WAVES": "lfoWaveNames",
        "MENU_RETRIGGER": "retriggerNames", "MENU_NEXT_PATTERN": "nextPatternNames", "MENU_SEQ_QUANT": "quantisationNames",
        "MENU_TRANS": "transientNames", "MENU_MIDI": "midiModes", "MENU_MIDI_ROUTING": "midiRoutingNames",
        "MENU_MIDI_FILTERING": "midiFilterNames", "MENU_PPQ": "ppqNames", "MENU_TRACK_SCALE": "trackScaleNames",
        "MENU_FILE_LOAD_BACKGROUND": "backgroundLoadNames",
    }
    lists = {}
    for menu_name, arr in list_arrays.items():
        lists[str(menu_ids[menu_name])] = parse_list(text_h, arr)

    # labels: TEXT_x -> (SHORT_y, LONG_z) via valueNames[], then strings
    text_enum = parse_enum(menu_h, "NamesEnum")
    short_enum = parse_enum(menu_h, "shortNamesEnum")
    long_enum = parse_enum(menu_h, "longNamesEnum")
    short_str = parse_string_rows(text_h, "shortNames")
    long_str = parse_string_rows(text_h, "longNames")
    m = re.search(r"valueNames\s*\[\s*NUM_NAMES\s*\]\s*PROGMEM\s*=\s*\{(.*?)\n\s*\}\s*;", preprocess(menu_c), flags=re.S)
    triples = re.findall(r"\{\s*(SHORT_\w+)\s*,\s*(CAT_\w+)\s*,\s*(LONG_\w+)\s*\}", strip_comments(m.group(1)))
    text_by_index = {v: k for k, v in text_enum.items()}
    cat_enum = parse_enum(menu_h, "catNamesEnum")
    cat_str = parse_string_rows(text_h, "catNames")
    label_of_text, cat_of_text = {}, {}
    for i, (s, c, l) in enumerate(triples):
        tname = text_by_index.get(i)
        if tname:
            label_of_text[tname] = (short_str[short_enum[s]].strip(), long_str[long_enum[l]].strip())
            cat_of_text[tname] = cat_str[cat_enum[c]].strip()

    # menuPages.h: TEXT_ label used for each PAR_ (first occurrence wins)
    label_of_par = {}
    body = strip_comments(preprocess(pages_h))
    for row in re.findall(r"\{([^{}]*TEXT_[^{}]*)\}", body):
        toks = [t.strip() for t in row.split(",") if t.strip()]
        texts = [t for t in toks if t.startswith("TEXT_")]
        pars = [t for t in toks if t.startswith("PAR_")]
        for t, p in zip(texts, pars):
            if p != "PAR_NONE" and t in label_of_text and p not in label_of_par:
                label_of_par[p] = label_of_text[t]

    # Global CC / NRPN receive tables
    def table(name):
        """Designated ([n] = PAR_X) or positional (PAR_X, PAR_Y, ...) initializer."""
        m = re.search(name + r"\s*\[[^\]]*\]\s*=\s*\{(.*?)\}\s*;", strip_comments(gmp_c), flags=re.S)
        body = m.group(1)
        if "[" in body:
            return {int(n): p for n, p in re.findall(r"\[(\d+)\]\s*=\s*(PAR_\w+)", body)}
        items = [t.strip() for t in body.split(",") if t.strip()]
        return {i: p for i, p in enumerate(items) if p.startswith("PAR_") and p != "PAR_NONE"}
    cc_tab, nrpn_tab = table("globalMidiParser_ccToRawParam"), table("globalMidiParser_nrpnToRawParam")
    addr = {}
    for n, p in nrpn_tab.items():
        addr.setdefault(p, {})["nrpn"] = n
    for n, p in cc_tab.items():
        addr.setdefault(p, {})["cc"] = n  # CC preferred when both exist (as firmware TX)

    # Target selectors are exchanged over MIDI only by firmware with the Session
    # 042 change (midi-kit-dump branch); nothing is excluded any more.
    excluded = re.compile(r"(?!)")
    params = {}
    for name in sorted(set(label_of_par) | set(addr), key=lambda n: par.get(n, 9999)):
        if name not in par:
            continue
        idx = par[name]
        d, menu = ptype[idx]
        short, long_ = label_of_par.get(name, ("", ""))
        params[name] = {
            "id": idx, "type": d, "menu": menu, "short": short, "long": long_,
            "cc": addr.get(name, {}).get("cc"), "nrpn": addr.get(name, {}).get("nrpn"),
            "excluded": bool(excluded.match(name)),
        }

    # Modulation target list (LFO dst / velocity dst values are indices into it),
    # per-voice sections and the gap map used when LFO voi changes (Cc2Text.c).
    cc2 = strip_comments(preprocess(read(os.path.join(avr, "Menu", "Cc2Text.c"))))
    m = re.search(r"modTargets\s*\[[^\]]*\][^=]*=\s*\{(.*?)\}\s*;", cc2, flags=re.S)
    targets = []
    for t, p in re.findall(r"\{\s*(TEXT_\w+)\s*,\s*(PAR_\w+)\s*\}", m.group(1)):
        short, long_ = label_of_text.get(t, ("", ""))
        targets.append({"param": p, "short": short, "cat": cat_of_text.get(t, ""), "long": long_})
    m = re.search(r"modTargetVoiceOffsets\s*\[\s*6\s*\][^=]*=\s*\{(.*?)\}\s*;", cc2, flags=re.S)
    voice_ranges = [[int(a), int(b)] for a, b in re.findall(r"\{\s*(\d+)\s*,\s*(\d+)\s*\}", m.group(1))]
    m = re.search(r"modTargetGapMap\s*\[\s*\][^=]*=\s*\{(.*?)\}\s*;", cc2, flags=re.S)
    gap_map = [int(x, 16) for x in re.findall(r"0x[0-9A-Fa-f]+", m.group(1))]
    if len(voice_ranges) != 6 or not targets or not gap_map:
        raise SystemExit("modulation target tables not found")

    # .SND kit file: 8-byte name, then parameter_values[0..END_OF_KIT_PARAMETERS).
    # Per-voice masks (presetManager.c voiceNpresetMask[]) say which bytes one
    # drum voice owns. The default kit is SD_CARD/P000.SND with the load
    # corrections of preset_readKitToTemp() applied.
    pm = strip_comments(read(os.path.join(avr, "Preset", "presetManager.c")))
    masks = []
    for n in range(1, 7):
        m = re.search(r"voice%dpresetMask\s*\[[^\]]*\]\s*=\s*\{(.*?)\}" % n, pm, flags=re.S)
        masks.append([int(x) for x in re.findall(r"\d+", m.group(1))])
    file_version = int(re.search(r"#define\s+FILE_VERSION\s+(\d+)", pm).group(1))
    kit_len = par["END_OF_KIT_PARAMETERS"]
    with open(os.path.join(repo, "SD_CARD", "P000.SND"), "rb") as f:
        raw = f.read()
    default_name = raw[:8].decode("latin-1")
    values = list(raw[8:8 + kit_len]) + [0] * max(0, kit_len - (len(raw) - 8))
    if values[par["PAR_VOICE_DECIMATION_ALL"]] == 0:
        values[par["PAR_VOICE_DECIMATION_ALL"]] = 127
    for i in range(6):
        for k in ("PAR_VEL_DEST_1", "PAR_TARGET_LFO1"):
            if values[par[k] + i] >= len(targets):
                values[par[k] + i] = 0
    if values[par["PAR_KIT_VERSION"]] < file_version:
        if values[par["PAR_KIT_VERSION"]] < 2:
            for i in range(par["PAR_FILTER_TYPE_1"], par["PAR_FILTER_TYPE_6"] + 1):
                if values[i] == 6:
                    values[i] = 7
        values[par["PAR_KIT_VERSION"]] = file_version
    kit = {"length": kit_len, "fileVersion": file_version,
           "ids": {k: par[k] for k in ("PAR_KIT_VERSION", "PAR_VOICE_DECIMATION_ALL",
                                       "PAR_FILTER_TYPE_1", "PAR_FILTER_TYPE_6",
                                       "PAR_VEL_DEST_1", "PAR_TARGET_LFO1", "PAR_VOICE_LFO1")},
           "voiceMasks": masks, "defaultKit": {"name": default_name, "values": values}}

    data = {"source": "Catalyst firmware", "params": params, "lists": lists,
            "modTargets": {"list": targets, "voiceRanges": voice_ranges, "gapMap": gap_map},
            "kit": kit,
            "text": {"off": "off", "on": "on", "mix": "mix", "fm": "fm", "any": "any"}}
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        f.write("// Generated by tools/gen_params.py from the Catalyst firmware source. Do not edit.\n")
        f.write("export const LXR = ")
        json.dump(data, f, indent=1, ensure_ascii=False)
        f.write(";\n")
    mapped = sum(1 for p in params.values() if p["cc"] is not None or p["nrpn"] is not None)
    print("params: %d (MIDI-mapped %d), lists: %d -> %s" % (len(params), mapped, len(lists), out_path))


if __name__ == "__main__":
    main()
