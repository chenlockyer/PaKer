"""Render the official campaign as an isometric contact sheet.

Each row follows one chapter in the exported campaign, using the exact
blueprint snapshots and test stages loaded by the game.

    python scripts/level-factory/render_preview.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
CAMPAIGN = ROOT / "public" / "official-campaign.json"
OUTPUT = ROOT / "docs" / "screenshots" / "official-levels.png"

BACKGROUND = (14, 18, 26)
TILE = (20, 26, 36)
GRID = (45, 57, 72)
INK = (232, 238, 246)
MUTED = (156, 174, 198)
FACE = (226, 232, 240)
FACE_SIDE = (139, 158, 183)
EDGE = (64, 78, 98)
ACCENT = (94, 234, 212)

YAW = math.radians(36)
PITCH = math.radians(21)

STAGE_LABEL = {"STABILITY": "稳定", "WIND": "侧风", "WEIGHT_DROP": "落物"}


def rotation_matrix(quaternion):
    x, y, z, w = quaternion
    return [
        [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
        [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
        [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
    ]


def transform(matrix, vector):
    return [sum(matrix[row][col] * vector[col] for col in range(3)) for row in range(3)]


def card_corners(card, dimensions):
    half = (dimensions["width"] / 2, dimensions["thickness"] / 2, dimensions["height"] / 2)
    matrix = rotation_matrix(card["quaternion"])
    corners = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                rotated = transform(matrix, (sx * half[0], sy * half[1], sz * half[2]))
                corners.append(tuple(
                    rotated[axis] + card["position"][axis] for axis in range(3)
                ))
    return corners


def to_view(point):
    x, y, z = point
    cos_yaw, sin_yaw = math.cos(YAW), math.sin(YAW)
    rx = x * cos_yaw - z * sin_yaw
    rz = x * sin_yaw + z * cos_yaw
    cos_pitch, sin_pitch = math.cos(PITCH), math.sin(PITCH)
    return (rx, y * cos_pitch - rz * sin_pitch, y * sin_pitch + rz * cos_pitch)


FACES = [
    ([0, 1, 3, 2], "side"),
    ([4, 5, 7, 6], "side"),
    ([0, 1, 5, 4], "face"),
    ([2, 3, 7, 6], "face"),
    ([0, 2, 6, 4], "side"),
    ([1, 3, 7, 5], "side"),
]


def render_structure(blueprint, width, height):
    # Draw the floor and cards on their own surface so the projected grid
    # cannot clip the labels or run into adjacent levels.
    factor = 3
    viewport = Image.new("RGB", (width * factor, height * factor), TILE)
    draw = ImageDraw.Draw(viewport)
    dimensions = blueprint["cardDimensions"]
    cards = blueprint["snapshot"]["cards"]

    corners_per_card = [card_corners(card, dimensions) for card in cards]
    view = [[to_view(point) for point in corners] for corners in corners_per_card]
    flat = [point for card in view for point in card]
    min_x = min(point[0] for point in flat)
    max_x = max(point[0] for point in flat)
    min_y = min(point[1] for point in flat)
    max_y = max(point[1] for point in flat)
    content_w = max(1e-3, max_x - min_x)
    content_h = max(1e-3, max_y - min_y)
    scale = min((width - 32) / content_w, (height - 20) / content_h)
    offset_x = (width - (min_x + max_x) * scale) / 2
    offset_y = (height + (min_y + max_y) * scale) / 2

    def screen(point):
        return (factor * (offset_x + point[0] * scale), factor * (offset_y - point[1] * scale))

    # floor grid at y = 0
    bounds = blueprint["snapshot"]["bounds"]
    extent = max(bounds["size"][0], bounds["size"][2]) * 0.65 + 0.4
    for step in range(-2, 3):
        value = step * extent / 2
        for a, b in (
            ((value, 0, -extent), (value, 0, extent)),
            ((-extent, 0, value), (extent, 0, value)),
        ):
            draw.line([screen(to_view(a)), screen(to_view(b))], fill=GRID, width=2)

    # Paint lower storeys first so a deck always covers the tops of its
    # supports. Within each layer paint from the back towards the camera.
    def paint_order(item):
        position = item[0]["position"]
        return round(position[1], 3), to_view(position)[2]

    for card, corners in sorted(zip(cards, view), key=paint_order):
        # Local Y is the face normal. Light the visible side from the upper left.
        nx, ny, nz = to_view([row[1] for row in rotation_matrix(card["quaternion"])])
        shade = 0.82 + (0.16 * ny - 0.12 * nx) * (1 if nz > 0 else -1)
        color = tuple(round(channel * shade) for channel in FACE)
        for indices, kind in sorted(FACES, key=lambda face: sum(corners[i][2] for i in face[0])):
            polygon = [screen(corners[i]) for i in indices]
            draw.polygon(polygon, fill=color if kind == "face" else FACE_SIDE, outline=EDGE, width=factor)

    return viewport.resize((width, height), Image.Resampling.LANCZOS)


def draw_level(image, level, number, box, fonts):
    font_title, font_meta, font_tiny = fonts
    x0, y0, x1, y1 = box
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle(box, radius=10, fill=TILE, outline=(40, 51, 68))
    blueprint = level["embeddedBlueprint"]
    structure = render_structure(blueprint, x1 - x0 - 24, y1 - y0 - 110)
    image.paste(structure, (x0 + 12, y0 + 68))

    stages = " → ".join(STAGE_LABEL[stage["testType"]] for stage in level["testStages"])
    target = math.floor(blueprint["cardDimensions"]["width"] * math.cos(math.radians(10)) * level["heightMultiplier"] * 10) / 10
    height = blueprint["snapshot"]["bounds"]["size"][1]
    draw.text((x0 + 18, y0 + 12), level["name"]["zh"], font=font_title, fill=INK)
    draw.text((x1 - 18, y0 + 12), number, font=font_title, fill=ACCENT, anchor="ra")
    draw.text(
        (x0 + 18, y0 + 42),
        f"{blueprint['cardCount']} 张牌    ·    高 {height:.1f} m    ·    目标 {target:.1f} m",
        font=font_meta,
        fill=MUTED,
    )
    draw.text((x0 + 18, y1 - 32), stages, font=font_meta, fill=ACCENT)
    draw.text((x1 - 18, y1 - 32), level["id"], font=font_tiny, fill=MUTED, anchor="ra")


def main():
    campaign = json.loads(CAMPAIGN.read_text(encoding="utf-8"))
    chapters = [
        (chapter["name"]["zh"], [entry["level"] for entry in chapter["levels"] if entry["enabled"]])
        for chapter in campaign["chapters"] if chapter["enabled"]
    ]
    columns = max(len(levels) for _, levels in chapters)
    count = sum(len(levels) for _, levels in chapters)
    tile_w, tile_h = 408, 332
    pad = 18
    header, chapter_header = 80, 54
    width = columns * tile_w + (columns + 1) * pad
    height = header + len(chapters) * (chapter_header + tile_h) + pad

    image = Image.new("RGB", (width, height), BACKGROUND)
    draw = ImageDraw.Draw(image)

    cjk = Path("C:/Windows/Fonts/msyh.ttc")
    latin = Path("C:/Windows/Fonts/segoeui.ttf")
    cjk_path = str(cjk if cjk.exists() else latin)

    title_font = ImageFont.truetype(cjk_path, 21)
    meta_font = ImageFont.truetype(cjk_path, 16)
    tiny_font = ImageFont.truetype(str(latin), 15)
    header_font = ImageFont.truetype(cjk_path, 32)

    draw.text((pad, 20), "PaKer 官方关卡 · 参考结构", font=header_font, fill=INK)
    draw.text(
        (width - pad, 29),
        f"{len(chapters)} 章    /    {count} 关    ·    全部通过 Rapier 物理验证",
        font=title_font,
        fill=ACCENT,
        anchor="ra",
    )

    for row, (name, levels) in enumerate(chapters):
        y0 = header + row * (chapter_header + tile_h) + chapter_header
        draw.text((pad, y0 - 40), name, font=title_font, fill=INK)
        line_start = pad + draw.textlength(name, font=title_font) + 18
        draw.line((line_start, y0 - 25, width - pad, y0 - 25), fill=GRID)
        for column, level in enumerate(levels):
            x0 = pad + column * (tile_w + pad)
            draw_level(image, level, f"{row + 1}-{column + 1}", (x0, y0, x0 + tile_w, y0 + tile_h),
                       (title_font, meta_font, tiny_font))

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    image.save(OUTPUT)
    print(f"wrote {OUTPUT} ({image.width}x{image.height})")


if __name__ == "__main__":
    main()
