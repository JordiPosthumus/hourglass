#!/usr/bin/env python3
"""Deterministic pure-stdlib PNG generator for examples/starter-bank/demo-chart-vision.

Requires zero third-party packages (uses only Python stdlib struct + zlib).
Run with `--check` to verify chart.png and ground-truth answer reproducibly.
"""
from pathlib import Path
import json
import struct
import sys
import zlib

POOLS = [
    ("Pool A", 128, 34),
    ("Pool B", 196, 52),
    ("Pool C", 174, 39),
    ("Pool D", 212, 48),
    ("Pool E", 160, 28),
]
LATENCY_THRESHOLD_MS = 45

# Clean 5x7 ASCII bitmap font (3x scaled -> 15x21 px crisp glyphs)
FONT_5X7 = {
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
    "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
    "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
    "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
    "/": ["00001", "00010", "00100", "01000", "10000", "00000", "00000"],
    "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
    ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
    ":": ["00000", "00100", "00100", "00000", "00100", "00100", "00000"],
    ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
    "<": ["00010", "00100", "01000", "10000", "01000", "00100", "00010"],
    "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
    "D": ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
    "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    "I": ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
    "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    "Q": ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
}


def compute_truth():
    eligible = [(name, thr, lat) for name, thr, lat in POOLS if lat < LATENCY_THRESHOLD_MS]
    best_name, best_thr, best_lat = max(eligible, key=lambda x: x[1])
    pool_a_thr = dict((n, t) for n, t, _ in POOLS)["Pool A"]
    diff = best_thr - pool_a_thr
    return {
        "eligible_pools": [n for n, _, _ in eligible],
        "best_pool": best_name,
        "best_throughput_req_min": best_thr,
        "best_latency_ms": best_lat,
        "pool_a_throughput_req_min": pool_a_thr,
        "difference_vs_pool_a": diff,
        "formatted_answer": f"{best_name} (+{diff} req/min vs Pool A)",
    }


def render_png() -> bytes:
    w, h = 920, 560
    bg = (249, 250, 247)
    buf = bytearray(bg * (w * h))

    def fill_rect(x0, y0, rw, rh, color):
        x1 = max(0, min(w, int(x0 + rw)))
        y1 = max(0, min(h, int(y0 + rh)))
        x0 = max(0, min(w, int(x0)))
        y0 = max(0, min(h, int(y0)))
        if x1 <= x0 or y1 <= y0:
            return
        row_bytes = bytes(color) * (x1 - x0)
        for y in range(y0, y1):
            idx = (y * w + x0) * 3
            buf[idx:idx + len(row_bytes)] = row_bytes

    def draw_text(text, x, y, scale=2, color=(22, 32, 28), align="left"):
        up = text.upper()
        adv = 6 * scale
        total_w = max(0, len(up) * adv - scale)
        if align == "center":
            x = int(x - total_w // 2)
        elif align == "right":
            x = int(x - total_w)
        cx = int(x)
        for ch in up:
            glyph = FONT_5X7.get(ch, FONT_5X7[" "])
            for gy, row in enumerate(glyph):
                for gx, bit in enumerate(row):
                    if bit == "1":
                        fill_rect(cx + gx * scale, y + gy * scale, scale, scale, color)
            cx += adv

    # Outer border & plot canvas
    fill_rect(16, 16, w - 32, h - 32, (226, 232, 228))
    fill_rect(18, 18, w - 36, h - 36, bg)

    draw_text("WORKER POOL THROUGHPUT VS P95 QUEUE LATENCY", 48, 34, scale=2, color=(18, 28, 24))

    # Legend swatches on clean second header line
    teal = (23, 123, 97)
    amber = (217, 130, 43)
    crimson = (190, 58, 48)
    grid_col = (220, 227, 222)
    axis_col = (60, 74, 68)

    fill_rect(48, 64, 18, 14, teal)
    draw_text("BATCH THROUGHPUT (REQ/MIN)", 74, 64, scale=2, color=teal)
    fill_rect(424, 64, 18, 14, amber)
    draw_text("P95 LATENCY (MS)", 450, 64, scale=2, color=amber)
    fill_rect(682, 70, 22, 3, crimson)
    draw_text("45 MS SLA LIMIT", 712, 64, scale=2, color=crimson)

    plot_x, plot_y = 88, 110
    plot_w, plot_h = 780, 360
    max_y = 240  # shared numeric axis 0..240

    fill_rect(plot_x, plot_y, plot_w, plot_h, (255, 255, 255))

    # Horizontal gridlines every 40 units
    for val in range(0, max_y + 1, 40):
        yy = int(plot_y + plot_h - (val / max_y) * plot_h)
        fill_rect(plot_x, yy, plot_w, 1, grid_col)
        draw_text(str(val), plot_x - 14, yy - 7, scale=2, color=axis_col, align="right")

    # Dashed 45 ms latency SLA guide line
    sla_y = int(plot_y + plot_h - (LATENCY_THRESHOLD_MS / max_y) * plot_h)
    for dx in range(0, plot_w, 14):
        fill_rect(plot_x + dx, sla_y, 8, 2, crimson)

    # Axes
    fill_rect(plot_x, plot_y, 2, plot_h + 2, axis_col)
    fill_rect(plot_x, plot_y + plot_h, plot_w, 2, axis_col)

    # Grouped bars for Pools A..E (with crisp white label backing)
    slot_w = plot_w // len(POOLS)
    bar_w = 44
    gap = 12
    for idx, (name, thr, lat) in enumerate(POOLS):
        cx = plot_x + idx * slot_w + slot_w // 2
        b1_x = cx - bar_w - gap // 2
        b2_x = cx + gap // 2

        h_thr = int(round((thr / max_y) * plot_h))
        y_thr = plot_y + plot_h - h_thr
        fill_rect(b1_x, y_thr, bar_w, h_thr, teal)
        fill_rect(b1_x + 2, y_thr - 23, bar_w - 4, 18, (255, 255, 255))
        draw_text(str(thr), b1_x + bar_w // 2, y_thr - 21, scale=2, color=teal, align="center")

        h_lat = int(round((lat / max_y) * plot_h))
        y_lat = plot_y + plot_h - h_lat
        fill_rect(b2_x, y_lat, bar_w, h_lat, amber)
        fill_rect(b2_x + 4, y_lat - 23, bar_w - 8, 18, (255, 255, 255))
        draw_text(str(lat), b2_x + bar_w // 2, y_lat - 21, scale=2, color=amber, align="center")

        draw_text(name, cx, plot_y + plot_h + 18, scale=2, color=(22, 32, 28), align="center")

    draw_text("SHARED NUMERIC SCALE (0 TO 240) FOR REQ/MIN AND MS", plot_x + plot_w // 2, 516, scale=2, color=(98, 112, 104), align="center")

    # Encode RGB PNG
    raw = bytearray()
    stride = w * 3
    for y in range(h):
        raw.append(0)
        raw.extend(buf[y * stride:(y + 1) * stride])

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")


def main():
    here = Path(__file__).resolve().parent
    png_path = here / "demo-chart-vision" / "chart.png"
    png_bytes = render_png()
    truth = compute_truth()
    if "--check" in sys.argv:
        assert png_path.is_file(), "chart.png is missing"
        assert png_path.read_bytes() == png_bytes, "chart.png bytes differ from deterministic generator"
        task = json.loads((here / "demo-chart-vision" / "task.json").read_text())
        ans_id = task["answer"]
        ans_text = next(o["text"] for o in task["options"] if o["id"] == ans_id)
        assert ans_text == truth["formatted_answer"], f"{ans_text!r} != {truth['formatted_answer']!r}"
        print("demo-chart-vision deterministic PNG & answer key verified:", truth["formatted_answer"])
        return
    png_path.parent.mkdir(parents=True, exist_ok=True)
    png_path.write_bytes(png_bytes)
    print(f"Wrote {png_path} ({len(png_bytes)} bytes) | truth={truth['formatted_answer']}")


if __name__ == "__main__":
    main()
