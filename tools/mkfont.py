#!/usr/bin/env python3
"""Pack Unscii (public domain, viznut.fi/unscii) .hex glyphs into the binary the site loads.

usage: mkfont.py unscii-16.hex out.bin [max_codepoint]
format: u32le count, u32le rows (8 or 16), then count * (u32le codepoint, rows * 1 byte, msb = left pixel)
"""
import struct, sys

src, dst = sys.argv[1], sys.argv[2]
top = int(sys.argv[3], 16) if len(sys.argv) > 3 else 0x10FFFF
lines = [l.strip().partition(":") for l in open(src) if ":" in l]
narrow = min(len(bits) for _, _, bits in lines)  # 8 px wide glyphs: 16 or 32 hex digits
glyphs, rows = [], narrow // 2
for cp, _, bits in lines:
    if len(bits) != narrow or int(cp, 16) > top:
        continue  # 16 px wide glyphs do not fit a text cell
    glyphs.append((int(cp, 16), bytes.fromhex(bits)))
with open(dst, "wb") as f:
    f.write(struct.pack("<II", len(glyphs), rows))
    for cp, data in glyphs:
        f.write(struct.pack("<I", cp) + data)
print(len(glyphs), "glyphs,", rows, "rows")
