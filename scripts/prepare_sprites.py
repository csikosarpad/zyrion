import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "src" / "assets" / "sprites"
ATLAS_WIDTH = 1024
PADDING = 4

SHEETS = {
    "ship_02": {
        "frames": {
            "player": (104, 28, 429, 333),
            "scout": (36, 450, 244, 685),
            "boss": (548, 25, 1130, 901),
            "energy_pickup": (28, 717, 100, 900),
            "red_bolt": (398, 700, 448, 899),
        },
        "masks": ["player"],
        "isolated": ["player", "scout", "boss"],
    },
    "ships_sprite_01": {
        "frames": {
            "fighter": (760, 288, 936, 467),
            "scout_alt": (28, 307, 166, 476),
            "turret": (461, 545, 652, 733),
            "boss_alt": (395, 11, 754, 535),
            "crate_red": (25, 725, 225, 910),
            "generator_red": (234, 740, 390, 910),
            "gate_red": (404, 726, 612, 910),
        },
        "isolated": ["fighter", "scout_alt", "turret", "boss_alt"],
    },
    "tereptargyak_effektek": {
        "frames": {
            "crate_small": (632, 123, 731, 235),
            "crate_medium": (730, 122, 828, 237),
            "crate_stack": (829, 58, 940, 237),
            "crate_large": (944, 25, 1130, 239),
            "helipad": (354, 40, 625, 245),
            "radar_left": (592, 260, 783, 468),
            "radar_right": (786, 260, 935, 467),
            "generator": (944, 260, 1130, 462),
            "gate": (365, 260, 564, 468),
            "shield": (24, 483, 233, 695),
            "shield_blue": (24, 703, 237, 907),
            "shield_break": (253, 703, 462, 909),
            "panel": (30, 28, 337, 308),
        },
        "holes": ["shield", "shield_blue", "shield_break"],
        "masks": ["crate_small", "crate_medium", "crate_stack", "crate_large", "generator", "radar_left"],
    },
    "terrain-features-sprites": {
        "frames": {
            "energy_cell": (685, 85, 943, 249),
            "arrow_cyan": (38, 563, 628, 652),
            "arrow_amber": (38, 686, 628, 775),
            "vent_square": (987, 525, 1244, 797),
            "gate_left": (40, 309, 168, 519),
            "gate_right": (501, 309, 634, 519),
            "gate_beam": (172, 344, 500, 402),
        },
        "clips": {
            "gate_left": [(0, 0), (128, 0), (128, 36), (114, 36), (114, 90), (128, 90), (128, 210), (0, 210)],
            "gate_right": [(0, 0), (133, 0), (133, 210), (0, 210), (0, 90), (15, 90), (15, 36), (0, 36)],
        },
        "opaque_regions": {"gate_beam": [(0, 25), (327, 25), (327, 29), (0, 29)]},
        "masks": ["arrow_cyan", "vent_square"],
    },
    "terrain-features-sprites-02": {
        "frames": {
            "platform": (35, 70, 355, 267),
            "vent_round": (386, 71, 663, 268),
            "bunker": (702, 55, 950, 255),
            "dock_panel": (1000, 84, 1245, 240),
            "turret_head": (105, 276, 275, 444),
        },
        "clips": {
            "turret_head": [(0, 0), (170, 0), (170, 124), (151, 143), (135, 149), (35, 149), (18, 143), (0, 124)],
        },
        "pivots": {"turret_head": (85, 137)},
        "masks": ["platform", "vent_round", "bunker", "dock_panel"],
    },
    "tereptargyak_sprite_01": {
        "frames": {
            "cargo_crate": (77, 48, 304, 240),
            "cooling_tower": (99, 286, 278, 522),
            "tank_cluster": (382, 284, 625, 524),
            "solar_array": (57, 562, 321, 780),
            "pipe_platform": (974, 584, 1260, 764),
        },
        "isolated": ["cargo_crate", "cooling_tower", "tank_cluster", "solar_array", "pipe_platform"],
        "masks": ["cargo_crate", "cooling_tower", "tank_cluster", "solar_array", "pipe_platform"],
    },
}


def remove_background(source, holes=(), opaque_region=()):
    source = source.convert("RGB")
    width, height = source.size
    mask = Image.new("L", source.size)
    pixels = source.get_flattened_data()
    mask.putdata([
        0 if min(pixel) > 200 or (max(pixel) > 175 and max(pixel) - min(pixel) > 20) else 255
        for pixel in pixels
    ])
    seeds = [(x, 0) for x in range(width)] + [(x, height - 1) for x in range(width)]
    seeds += [(0, y) for y in range(height)] + [(width - 1, y) for y in range(height)]
    seeds += list(holes)
    for point in seeds:
        if mask.getpixel(point) == 0:
            ImageDraw.floodfill(mask, point, 128)

    result = []
    for pixel, background in zip(pixels, mask.get_flattened_data()):
        if background != 128:
            result.append((*pixel, 255))
            continue
        # Recover color from the white matte rather than leaving white glow fringes.
        white = min(pixel)
        alpha = 255 - white
        if alpha < 8:
            result.append((0, 0, 0, 0))
        else:
            result.append((*(round((channel - white) * 255 / alpha) for channel in pixel), alpha))
    image = Image.new("RGBA", source.size)
    image.putdata(result)
    if opaque_region:
        # A beam core touching crop edges is not white background.
        opaque_mask = Image.new("L", source.size)
        ImageDraw.Draw(opaque_mask).polygon(opaque_region, fill=255)
        image.paste(source.convert("RGBA"), mask=opaque_mask)
    return image


def isolate_sprite(image):
    mask = image.getchannel("A").point(lambda alpha: 255 if alpha >= 8 else 0)
    center = (image.width // 2, image.height // 2)
    if mask.getpixel(center) != 255:
        raise ValueError("Sprite center is not inside its main component")
    ImageDraw.floodfill(mask, center, 128)
    result = image.copy()
    result.paste((0, 0, 0, 0), mask=mask.point(lambda value: 0 if value == 128 else 255))
    return result


def light_mask(image):
    pixels = []
    for red, green, blue, alpha in image.get_flattened_data():
        if green > red + 35 and blue > red + 35 and min(green, blue) > 110:
            value = max(green, blue)
            pixels.append((value, value, value, alpha))
        else:
            pixels.append((0, 0, 0, 0))
    mask = Image.new("RGBA", image.size)
    mask.putdata(pixels)
    if mask.getbbox() is None:
        raise ValueError("No cyan color-mask pixels found")
    return mask


def center_pivot(image, pivot):
    x, y = pivot
    if not (0 <= x < image.width and 0 <= y < image.height):
        raise ValueError("Pivot outside sprite")
    half_width = max(x, image.width - x)
    half_height = max(y, image.height - y)
    result = Image.new("RGBA", (half_width * 2, half_height * 2))
    result.paste(image, (half_width - x, half_height - y))
    return result


def pack(images):
    positions = {}
    x = y = PADDING
    row_height = 0
    for name, image in sorted(images.items(), key=lambda entry: entry[1].height, reverse=True):
        if image.width + PADDING * 2 > ATLAS_WIDTH:
            raise ValueError(f"Frame too wide: {name}")
        if x + image.width + PADDING > ATLAS_WIDTH:
            x = PADDING
            y += row_height + PADDING
            row_height = 0
        positions[name] = (x, y)
        x += image.width + PADDING
        row_height = max(row_height, image.height)
    height = y + row_height + PADDING
    if height > 2048:
        raise ValueError(f"Atlas exceeds the 2048px height limit: {height}")
    atlas = Image.new("RGBA", (ATLAS_WIDTH, height))
    frames = {}
    for name, image in images.items():
        x, y = positions[name]
        atlas.paste(image, (x, y))
        frames[name] = {
            "frame": {"x": x, "y": y, "w": image.width, "h": image.height},
            "rotated": False,
            "trimmed": False,
            "sourceSize": {"w": image.width, "h": image.height},
            "spriteSourceSize": {"x": 0, "y": 0, "w": image.width, "h": image.height},
        }
    return atlas, frames


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, config in SHEETS.items():
        source_path = ROOT / "plan" / f"{name}.jpg"
        images = {}
        with Image.open(source_path) as source:
            for frame, box in config["frames"].items():
                left, top, right, bottom = box
                if not (0 <= left < right <= source.width and 0 <= top < bottom <= source.height):
                    raise ValueError(f"Frame outside source image: {name}/{frame}")
                crop = source.crop(box)
                holes = [(crop.width // 2, crop.height // 2)] if frame in config.get("holes", []) else []
                images[frame] = remove_background(crop, holes, config.get("opaque_regions", {}).get(frame, ()))
                if frame in config.get("isolated", []):
                    images[frame] = isolate_sprite(images[frame])
                polygon = config.get("clips", {}).get(frame)
                if polygon:
                    mask = Image.new("L", images[frame].size)
                    ImageDraw.Draw(mask).polygon(polygon, fill=255)
                    images[frame].putalpha(ImageChops.multiply(images[frame].getchannel("A"), mask))
                pivot = config.get("pivots", {}).get(frame)
                if pivot:
                    images[frame] = center_pivot(images[frame], pivot)
        for frame in config.get("masks", []):
            images[f"{frame}_light"] = light_mask(images[frame])
        atlas, frames = pack(images)
        atlas.save(OUTPUT / f"{name}.png", optimize=True)
        data = {
            "frames": frames,
            "meta": {
                "app": "Zyrion local sprite preparation",
                "image": f"{name}.png",
                "format": "RGBA8888",
                "size": {"w": atlas.width, "h": atlas.height},
                "scale": "1",
            },
        }
        (OUTPUT / f"{name}.json").write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        print(f"{name}: {len(frames)} frames, {atlas.width}x{atlas.height}")


if __name__ == "__main__":
    main()
