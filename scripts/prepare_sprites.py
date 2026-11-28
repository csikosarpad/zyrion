import json
from pathlib import Path

from PIL import Image, ImageDraw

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
}


def remove_background(source, holes=()):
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
                images[frame] = remove_background(crop, holes)
                if frame in config.get("isolated", []):
                    images[frame] = isolate_sprite(images[frame])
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
