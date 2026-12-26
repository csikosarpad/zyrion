import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SOURCE_IMAGES = ROOT / "plan" / "images"
SOURCE_ATLASES = ROOT / "plan" / "atlaszok"
OUTPUT = ROOT / "src" / "assets" / "sprites"
ATLAS_WIDTH = 1024
PADDING = 4

SOURCE_ATLAS_NAMES = {
    "neon-forge-fleet", "crystal-rift-fleet", "magma-core-fleet",
    "antarctic-fleet", "destroyed_cannon_01",
}


def atlas_directory(name):
    return SOURCE_ATLASES if name.removesuffix("-light") in SOURCE_ATLAS_NAMES else OUTPUT


SHEETS = {
    "raider-special-fleet": {
        "source": "raider_backstabber_hook-inspector.jpg",
        "frames": {
            "raider": (8, 250, 231, 503),
            "backstabber": (496, 255, 676, 503),
            "hook": (930, 270, 1106, 472),
        },
    },
    "player-core": {
        "source": "player-reference-tier3.png",
        "frames": {
            "player": (0, 0, 1024, 1024),
        },
        "masks": ["player"],
        "reference_player": True,
        "reference_weapon_layers": "player-reference-terv_01.jpg",
        # Transparent, pre-composed 325x305 canvases from plan/images/<name>.png,
        # expanded to the player's 325x420 source canvas and stored as trimmed frames.
        "prepared": ("nose_cannon", "nose_kinetic", "nose_plasma", "nose_laser"),
    },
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
    "packages": {
        "source": "packages.png",
        "source_dir": "plan",
        "frames": {
            "energy": (0, 0, 460, 756),
            "shield": (460, 0, 900, 756),
            "xp": (900, 0, 1344, 756),
        },
        "matte": "gray",
        "trim": True,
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
            "gate_wreck_left": (0, 0, 656, 812),
            "gate_wreck_right": (656, 0, 1312, 812),
        },
        "sources": {"gate_wreck_left": "destroyed_gate_01", "gate_wreck_right": "destroyed_gate_01"},
        "sizes": {"gate_wreck_left": (164, 203), "gate_wreck_right": (164, 203)},
        "hole_points": {"gate_wreck_right": [(79, 485)]},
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
    "ship_03": {
        "frames": {
            "sentinel": (5, 10, 656, 627),
            "scout": (12, 635, 211, 856),
            "fighter": (222, 637, 455, 856),
        },
        "isolated": ["sentinel", "scout", "fighter"],
    },
    "ship_04": {
        "frames": {"sentinel": (2, 3, 633, 623)},
        "hole_points": {"sentinel": [
            (230, 126), (402, 129), (151, 281), (472, 373), (467, 258), (394, 453), (214, 443),
        ]},
        "isolated": ["sentinel"],
    },
    "ship_05": {
        "frames": {
            "scout": (14, 547, 218, 859),
            "fighter": (237, 556, 486, 850),
            "turret_head": (4, 17, 332, 287),
        },
        "isolated": ["scout", "fighter"],
        "clips": {"turret_head": [
            (246, 8), (264, 25), (260, 51), (247, 59), (280, 55), (294, 70),
            (286, 88), (308, 88), (321, 111), (310, 123), (302, 125), (309, 151),
            (300, 163), (263, 187), (242, 201), (216, 202), (193, 204), (176, 195),
            (72, 251), (57, 226), (141, 175), (154, 163), (140, 147), (138, 128),
            (34, 173), (16, 167), (5, 150), (12, 143), (95, 97), (106, 84),
            (100, 73), (109, 60), (168, 27), (206, 16), (211, 21), (235, 9),
        ]},
        "pivots": {"turret_head": (203, 136)},
        "rotations": {"turret_head": -120},
    },
    "ship_06": {
        "frames": {
            "green_ship": (744, 376, 1182, 614),
            "turret_head": (100, 8, 440, 280),
        },
        "isolated": ["green_ship"],
        "clips": {"turret_head": [
            (49, 115), (79, 85), (122, 82), (148, 85), (170, 80), (297, 5),
            (315, 16), (318, 31), (311, 42), (213, 104), (235, 92), (310, 50),
            (327, 49), (336, 67), (331, 83), (227, 143), (217, 154), (220, 180),
            (193, 212), (161, 235), (127, 245), (90, 243), (60, 224), (46, 203),
            (30, 186), (19, 158), (15, 135),
        ]},
        "pivots": {"turret_head": (115, 168)},
        "rotations": {"green_ship": 90, "turret_head": 58},
    },
    "ship_07": {
        "frames": {"sentinel": (431, 3, 818, 856)},
        "isolated": ["sentinel"],
        "rotations": {"sentinel": 180},
    },
    "ship_08": {
        "frames": {
            "dart": (819, 11, 1237, 480),
            "winged": (5, 8, 447, 373),
            "gunship": (16, 396, 425, 828),
        },
        "isolated": ["dart", "winged", "gunship"],
    },
    "neon-forge-floor": {
        "source": "terrain-bg-05",
        "frames": {"floor": (0, 0, 768, 1376)},
        "background": True,
    },
    "crystal-rift-floor": {
        "source": "terrain-bg-04",
        "frames": {"floor": (0, 0, 896, 1200)},
        "background": True,
    },
    "magma-core-floor": {
        "source": "terrain-bg-03",
        "frames": {"floor": (0, 0, 896, 1200)},
        "background": True,
    },
    "antarctic-floor": {
        "source": "antarktis-floor.jpg",
        "source_dir": "plan",
        "frames": {"floor": (0, 0, 1024, 1024)},
        "background": True,
    },
    "antarctic-terrain": {
        "source": "antarktis-terrain-props.jpeg",
        "source_dir": "plan",
        "frames": {
            "ice_rock": (0, 0, 120, 80),
            "ice_cluster": (120, 0, 260, 100),
            "ice_spire": (285, 75, 405, 180),
            "snow_bank": (0, 160, 170, 260),
            "ice_arch": (420, 150, 570, 270),
            "research_station": (350, 180, 490, 290),
            "camp_tent": (0, 285, 170, 390),
            "communications": (500, 300, 650, 405),
            "solar_station": (650, 300, 795, 405),
            "cargo_containers": (350, 420, 540, 525),
            "ice_barrier": (790, 210, 945, 370),
            "arrows": (160, 240, 280, 360),
            "platform": (390, 175, 535, 270),
            "vent_round": (530, 175, 660, 270),
            "vent_square": (350, 420, 480, 525),
            "panel": (640, 220, 780, 320),
        },
        "black_matte": True,
        "adaptive_masks": True,
    },
    "terrain-clouds-sprites-01": {
        "frames": {
            "fog_dense": (38, 35, 638, 396),
            "fog_curl": (42, 487, 634, 770),
            "cloud_wisp": (668, 35, 1250, 250),
            "cloud_small": (690, 575, 947, 769),
        },
        "hole_points": {"cloud_wisp": [(419, 95), (228, 172)]},
        "soften": True,
    },
    "destroyed_cannon_01": {
        "frames": {
            "cannon_wreck": (50, 0, 615, 380),
            "cannon_wreck_red": (440, 325, 975, 710),
        },
        "clips": {
            "cannon_wreck_red": [(0, 55), (130, 55), (130, 0), (535, 0), (535, 385), (0, 385)],
        },
        "rotations": {"cannon_wreck": -90, "cannon_wreck_red": -90},
        "sizes": {"cannon_wreck": (170, 256), "cannon_wreck_red": (184, 256)},
    },
}

for name in ("ship_explosion_sprite_01", "ship_explosion_sprite_02", "ship_explosion_sprite_03", "terrain_explosion_sprite_01"):
    SHEETS[name] = {
        "frames": {
            f"frame_{index:02d}": ((index % 4) * 256, (index // 4) * 256,
                                  (index % 4 + 1) * 256, (index // 4 + 1) * 256)
            for index in range(16)
        },
        "black_matte": True,
    }

COMPOSITES = {
    "terrain-combat": ("terrain-features-sprites", "terrain-features-sprites-02"),
    "terrain-props": ("tereptargyak_effektek", "tereptargyak_sprite_01"),
    "fortress-fleet": ("ship_04", "ship_05"),
    "reactor-fleet": ("ship_06", "ship_07", "ship_08"),
}

BOSS_ATLASES = {
    "boss-fleet-01": {
        "neon_forge_boss": "neon-forge-fleet",
        "crystal_rift_boss": "crystal-rift-fleet",
    },
    "boss-fleet-02": {
        "magma_core_boss": "magma-core-fleet",
        "antarctic_boss": "antarctic-fleet",
    },
}

RUNTIME_SHEETS = (
    "player-core",
    "main-fleet",
    "main-ground",
    "boss-fleet-01",
    "boss-fleet-02",
    "terrain-combat",
    "terrain-props",
    "neon-forge-floor",
    "crystal-rift-floor",
    "magma-core-floor",
    "antarctic-floor",
    "antarctic-terrain",
    "terrain-clouds-sprites-01",
    "ship_explosion_sprite_01",
    "ship_explosion_sprite_02",
    "terrain_explosion_sprite_01",
    "packages",
)
SOURCE_SHEETS = (
    "antarctic-fleet", "antarctic-fleet-light", "destroyed_cannon_01",
    "neon-forge-fleet-light",
)
LIGHT_ATLASES = ("neon-forge-fleet", "antarctic-fleet")
LIGHT_FRAME_GAINS = {
    "neon-forge-fleet": {
        "bomber": 1.15,
        "neon_forge_boss": 1.4,
    },
}
LIGHT_FRAME_NAMES = {
    "neon-forge-fleet": (
        "scout", "fighter", "heavy", "turret_head", "bomber", "neon_forge_boss",
    ),
    "antarctic-fleet": (
        "scout", "fighter", "heavy", "turret_head", "bomber", "antarctic_boss",
    ),
}


def remove_black_background(source):
    crop = source.convert("RGB").crop((3, 3, source.width - 3, source.height - 3))
    pixels = []
    for pixel in crop.get_flattened_data():
        alpha = round(max(0, min(1, (max(pixel) - 2) / 32)) * 255)
        if alpha == 0:
            pixels.append((0, 0, 0, 0))
        else:
            pixels.append((*(min(255, round(channel * 255 / alpha)) for channel in pixel), alpha))
    image = Image.new("RGBA", crop.size)
    image.putdata(pixels)
    result = Image.new("RGBA", source.size)
    result.paste(image, (3, 3))
    return result


def remove_gray_background(source):
    source = source.convert("RGB")
    width, height = source.size
    pixels = source.get_flattened_data()
    mask = Image.new("L", source.size)
    mask.putdata([
        0 if min(pixel) >= 90 and max(pixel) - min(pixel) <= 60 else 255
        for pixel in pixels
    ])
    seeds = [(x, 0) for x in range(width)] + [(x, height - 1) for x in range(width)]
    seeds += [(0, y) for y in range(height)] + [(width - 1, y) for y in range(height)]
    for point in seeds:
        if mask.getpixel(point) == 0:
            ImageDraw.floodfill(mask, point, 128)

    result = Image.new("RGBA", source.size)
    result.putdata([
        (0, 0, 0, 0) if background == 128 else (*pixel, 255)
        for pixel, background in zip(pixels, mask.get_flattened_data())
    ])
    return result


def blend_wrap_seam(image, radius=40, blur_radius=9):
    image = image.convert("RGB")
    wrap = Image.blend(
        image.crop((0, 0, image.width, 1)),
        image.crop((0, image.height - 1, image.width, image.height)),
        0.5,
    )
    result = image.copy()
    result.paste(wrap, (0, 0))
    result.paste(wrap, (0, result.height - 1))
    blurred = result.filter(ImageFilter.GaussianBlur(blur_radius))
    for row in range(radius):
        weight = 1 - row / radius
        original_rows = result.crop((0, row, result.width, row + 1))
        blurred_rows = blurred.crop((0, row, result.width, row + 1))
        blended_rows = Image.blend(original_rows, blurred_rows, weight)
        result.paste(blended_rows, (0, row))
        bottom_row = result.height - row - 1
        original_rows = result.crop((0, bottom_row, result.width, bottom_row + 1))
        blurred_rows = blurred.crop((0, bottom_row, result.width, bottom_row + 1))
        blended_rows = Image.blend(original_rows, blurred_rows, weight)
        result.paste(blended_rows, (0, bottom_row))
    first = result.crop((0, 0, result.width, 1))
    last = result.crop((0, result.height - 1, result.width, result.height))
    averaged = Image.blend(first, last, 0.5)
    result.paste(averaged, (0, 0))
    result.paste(averaged, (0, result.height - 1))
    return result


def floor_light_mask(image):
    pixels = []
    for red, green, blue in image.convert("RGB").get_flattened_data():
        maximum = max(red, green, blue)
        saturation = (maximum - min(red, green, blue)) / max(maximum, 1)
        luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue
        light = max(0, min(1, (luminance - 80) / 110)) ** 1.5
        light *= min(1, saturation * 3.2)
        pixels.append((round(light * 255),))
    mask = Image.new("L", image.size)
    mask.putdata([value for (value,) in pixels])
    return Image.merge("RGBA", (*((image.convert("RGB").getchannel(channel)) for channel in "RGB"), mask))


def prepare_background(source):
    image = ImageOps.fit(source.convert("RGB"), (720, 1280), method=Image.Resampling.LANCZOS)
    image = ImageEnhance.Color(image).enhance(0.65)
    image = ImageEnhance.Brightness(image).enhance(0.46)
    image = image.filter(ImageFilter.GaussianBlur(0.45))
    overlap = 128
    top = image.crop((0, 0, image.width, overlap))
    bottom = image.crop((0, image.height - overlap, image.width, image.height))
    mask = Image.new("L", (1, overlap))
    mask.putdata([round(255 * y / (overlap - 1)) for y in range(overlap)])
    transition = Image.composite(top, bottom, mask.resize((image.width, overlap)))
    result = image.crop((0, overlap, image.width, image.height))
    result.paste(transition, (0, result.height - overlap))
    # Match the wrap boundary exactly, without stretching the portrait artwork.
    result.paste(result.crop((0, 0, result.width, 1)), (0, result.height - 1))
    return blend_wrap_seam(result).convert("RGBA")


def prepare_reference_player(source):
    image = source.convert("RGBA")
    alpha = image.getchannel("A").point(lambda value: 0 if value < 48 else value)
    image.putalpha(alpha)
    bbox = alpha.getbbox()
    if bbox is None:
        raise ValueError("Reference player image is empty")
    crop = image.crop(bbox)
    crop.thumbnail((305, 390), Image.Resampling.LANCZOS)
    result = Image.new("RGBA", (325, 420))
    result.alpha_composite(crop, ((result.width - crop.width) // 2,
                                  (result.height - crop.height) // 2))
    return result


def prepare_reference_weapon_layers(source):
    boxes = {
        "plasma": (15, 378, 150, 443),
        "kinetic": (15, 485, 150, 545),
        "laser": (5, 585, 155, 637),
    }
    layers = {}
    for kind, box in boxes.items():
        weapon = remove_background(source.crop(box))
        bounds = weapon.getchannel("A").getbbox()
        if bounds is None:
            raise ValueError(f"Reference weapon image is empty: {kind}")
        weapon = weapon.crop(bounds).transpose(Image.Transpose.ROTATE_270)
        weapon.thumbnail((62, 148), Image.Resampling.LANCZOS)
        for side, x in (("left", 49), ("right", 251)):
            canvas = Image.new("RGBA", (325, 420))
            if side == "right":
                weapon = ImageOps.mirror(weapon)
            canvas.alpha_composite(weapon, (x - weapon.width // 2, 240 - weapon.height // 2))
            layers[f"wing_{kind}_{side}"] = canvas
    return layers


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


def remove_white_matte(source):
    source = source.convert("RGB")
    pixels = []
    for red, green, blue in source.get_flattened_data():
        white = min(red, green, blue)
        if white >= 246:
            pixels.append((0, 0, 0, 0))
            continue
        alpha = min(255, round((255 - white) * 2.2))
        if alpha < 6:
            pixels.append((0, 0, 0, 0))
            continue
        pixels.append((
            min(255, round((red - white) * 255 / max(alpha, 1) + white)),
            min(255, round((green - white) * 255 / max(alpha, 1) + white)),
            min(255, round((blue - white) * 255 / max(alpha, 1) + white)),
            alpha,
        ))
    image = Image.new("RGBA", source.size)
    image.putdata(pixels)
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


def isolate_largest_component(image):
    mask = image.getchannel("A").point(lambda alpha: 255 if alpha >= 8 else 0)
    best = Image.new("L", image.size)
    best_count = 0
    for y in range(mask.height):
        for x in range(mask.width):
            if mask.getpixel((x, y)) != 255:
                continue
            ImageDraw.floodfill(mask, (x, y), 128)
            count = sum(1 for value in mask.get_flattened_data() if value == 128)
            component = mask.point(lambda value: 255 if value == 128 else 0)
            mask = ImageChops.difference(mask, component.point(lambda value: 64 if value else 0))
            if count > best_count:
                best_count = count
                best = component
    result = image.copy()
    result.putalpha(ImageChops.multiply(image.getchannel("A"), best))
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


def adaptive_light_mask(image, gain=1):
    rgba = image.convert("RGBA")
    luminances = []
    measurements = []
    for red, green, blue, alpha in rgba.get_flattened_data():
        maximum = max(red, green, blue)
        minimum = min(red, green, blue)
        saturation = (maximum - minimum) / max(maximum, 1)
        luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue
        measurements.append((red, green, blue, alpha, saturation, luminance))
        if alpha > 8:
            luminances.append(luminance)
    if not luminances:
        return Image.new("RGBA", image.size)
    luminances.sort()
    percentile = luminances[min(len(luminances) - 1, round((len(luminances) - 1) * 0.82))]
    mask_pixels = []
    for _, _, _, alpha, saturation, luminance in measurements:
        gate = min(1, saturation * 3)
        glow = max(0, min(1, (luminance - percentile * 0.72) / max(percentile * 0.45, 1))) ** 1.3
        value = min(1, glow * gate * gain)
        mask_pixels.append(round((value if alpha > 8 else 0) * 255))
    mask = Image.new("L", image.size)
    mask.putdata(mask_pixels)
    blurred = mask.filter(ImageFilter.GaussianBlur(1.1))
    blurred_pixels = []
    for blurred_value, value in zip(blurred.get_flattened_data(), mask_pixels):
        blurred_pixels.append(round(min(255, blurred_value * 1.25) if value > 20 else 0))
    soft = Image.new("L", image.size)
    soft.putdata(blurred_pixels)
    soft = soft.filter(ImageFilter.GaussianBlur(0.8))
    return Image.merge("RGBA", (
        rgba.getchannel("R"), rgba.getchannel("G"), rgba.getchannel("B"), soft,
    ))


def write_light_atlas(name):
    directory = atlas_directory(name)
    atlas_path = directory / f"{name}.png"
    data_path = directory / f"{name}.json"
    if not atlas_path.exists() or not data_path.exists():
        raise FileNotFoundError(f"Missing base fleet atlas for {name}")
    data = json.loads(data_path.read_text(encoding="utf-8"))
    with Image.open(atlas_path) as source:
        atlas = source.convert("RGBA")
    light = Image.new("RGBA", atlas.size)
    gains = LIGHT_FRAME_GAINS.get(name, {})
    images = {}
    frames = {}
    for frame_name in LIGHT_FRAME_NAMES.get(name, tuple(data["frames"])):
        frame_data = data["frames"][frame_name]
        frame = frame_data["frame"]
        box = (frame["x"], frame["y"], frame["x"] + frame["w"], frame["y"] + frame["h"])
        light_frame = adaptive_light_mask(atlas.crop(box), gains.get(frame_name, 1))
        images[f"{frame_name}_light"] = (light_frame, frame_data)
    light, positions = pack({name: image for name, (image, _) in images.items()}, 512)
    frames = {}
    for key, (image, frame_data) in images.items():
        x = positions[key]["frame"]["x"]
        y = positions[key]["frame"]["y"]
        frames[key] = {
            **frame_data,
            "frame": {"x": x, "y": y, "w": image.width, "h": image.height},
        }
    light_name = f"{name}-light"
    light_path = directory / f"{light_name}.png"
    light.save(light_path, optimize=True)
    light_data = {
        "frames": frames,
        "meta": {
            "app": "Zyrion local sprite preparation",
            "image": light_path.name,
            "format": "RGBA8888",
            "size": {"w": light.width, "h": light.height},
            "scale": "1",
        },
    }
    (directory / f"{light_name}.json").write_text(
        json.dumps(light_data, indent=2) + "\n", encoding="utf-8")
    print(f"{light_name}: {len(frames)} frames, {light.width}x{light.height}")


def write_combat_weapon_atlas():
    atlas_path = OUTPUT / "combat-weapon.png"
    data_path = OUTPUT / "combat-weapon.json"
    if not atlas_path.exists() or not data_path.exists():
        raise FileNotFoundError("combat-weapon assets must be prepared externally")
    data = json.loads(data_path.read_text(encoding="utf-8"))
    required_frames = {"bomber_bomb", "magma_bomb"}
    missing = required_frames - data["frames"].keys()
    if missing:
        raise ValueError(f"combat-weapon is missing frames: {', '.join(sorted(missing))}")
    print(f"combat-weapon: validated {len(required_frames)} externally prepared frames")


def center_pivot(image, pivot):
    x, y = pivot
    if not (0 <= x < image.width and 0 <= y < image.height):
        raise ValueError("Pivot outside sprite")
    half_width = max(x, image.width - x)
    half_height = max(y, image.height - y)
    result = Image.new("RGBA", (half_width * 2, half_height * 2))
    result.paste(image, (half_width - x, half_height - y))
    return result


def pack(images, width=ATLAS_WIDTH, trims=None):
    positions = {}
    x = y = PADDING
    row_height = 0
    for name, image in sorted(images.items(), key=lambda entry: entry[1].height, reverse=True):
        if image.width + PADDING * 2 > width:
            raise ValueError(f"Frame too wide: {name}")
        if x + image.width + PADDING > width:
            x = PADDING
            y += row_height + PADDING
            row_height = 0
        positions[name] = (x, y)
        x += image.width + PADDING
        row_height = max(row_height, image.height)
    height = y + row_height + PADDING
    if height > 2048:
        raise ValueError(f"Atlas exceeds the 2048px height limit: {height}")
    atlas = Image.new("RGBA", (width, height))
    frames = {}
    for name, image in images.items():
        x, y = positions[name]
        atlas.paste(image, (x, y))
        trim = (trims or {}).get(name)
        frames[name] = {
            "frame": {"x": x, "y": y, "w": image.width, "h": image.height},
            "rotated": False,
            "trimmed": trim is not None,
            "sourceSize": {"w": trim[0], "h": trim[1]} if trim else {"w": image.width, "h": image.height},
            "spriteSourceSize": {"x": trim[2], "y": trim[3], "w": image.width, "h": image.height}
            if trim else {"x": 0, "y": 0, "w": image.width, "h": image.height},
        }
    return atlas, frames


def prepare_main_sprite(image, selection):
    source = image.convert("RGBA")
    gray = ImageEnhance.Brightness(ImageOps.grayscale(source)).enhance(1.35)
    alpha = source.getchannel("A")
    body = Image.merge("RGBA", (gray, gray, gray, alpha))
    mask_alpha = ImageChops.multiply(selection, alpha)
    mask_gray = ImageEnhance.Brightness(gray).enhance(1.3)
    mask = Image.merge("RGBA", (mask_gray, mask_gray, mask_gray, mask_alpha))
    return body, mask


def prepare_main_aircraft(image, polygons):
    selection = Image.new("L", image.size)
    draw = ImageDraw.Draw(selection)
    width, height = image.size
    for polygon in polygons:
        draw.polygon([(round(x * width), round(y * height)) for x, y in polygon], fill=205)
    return prepare_main_sprite(image, selection)


def prepare_main_scout(image):
    return prepare_main_aircraft(image, (
        ((0.04, 0.29), (0.32, 0.29), (0.32, 0.46), (0.04, 0.39)),
        ((0.68, 0.29), (0.96, 0.29), (0.96, 0.39), (0.68, 0.46)),
        ((0.42, 0.01), (0.58, 0.01), (0.58, 0.25), (0.42, 0.25)),
        ((0.43, 0.56), (0.57, 0.56), (0.57, 0.73), (0.43, 0.73)),
    ))


def prepare_main_colored(image):
    selection = Image.new("L", image.size)
    selection.putdata([
        round(min(1, max(0, (max(r, g, b) - min(r, g, b) - 25) / 55)) * 205)
        if max(r, g, b) > 85 else 0
        for r, g, b, _ in image.convert("RGBA").get_flattened_data()
    ])
    return prepare_main_sprite(image, selection)


def write_main_atlas(name, sources):
    images = {}
    trims = {}
    for frame_name, source_name in sources.items():
        directory = atlas_directory(source_name)
        data = json.loads((directory / f"{source_name}.json").read_text(encoding="utf-8"))
        frame = data["frames"][frame_name]
        region = frame["frame"]
        box = (region["x"], region["y"], region["x"] + region["w"], region["y"] + region["h"])
        with Image.open(directory / f"{source_name}.png") as source:
            crop = source.crop(box)
        if frame_name == "scout":
            body, mask = prepare_main_scout(crop)
        elif frame_name in ("fighter", "heavy", "bomber"):
            body, mask = prepare_main_aircraft(crop, (
                ((0.04, 0.24), (0.34, 0.24), (0.34, 0.57), (0.04, 0.46)),
                ((0.66, 0.24), (0.96, 0.24), (0.96, 0.46), (0.66, 0.57)),
                ((0.40, 0.02), (0.60, 0.02), (0.60, 0.27), (0.40, 0.27)),
                ((0.43, 0.58), (0.57, 0.58), (0.57, 0.82), (0.43, 0.82)),
            ))
        else:
            body, mask = prepare_main_colored(crop)
        images[frame_name] = body
        images[f"{frame_name}_mask"] = mask
        if frame["trimmed"]:
            original = frame["sourceSize"]
            trim = frame["spriteSourceSize"]
            trim_data = (original["w"], original["h"], trim["x"], trim["y"])
            trims[frame_name] = trims[f"{frame_name}_mask"] = trim_data
    atlas, frames = pack(
        images, width=1024, trims=trims,
    )
    atlas.save(OUTPUT / f"{name}.png", optimize=True)
    metadata = {
        "frames": frames,
        "meta": {
            "app": "Zyrion local sprite preparation",
            "image": f"{name}.png",
            "format": "RGBA8888",
            "size": {"w": atlas.width, "h": atlas.height},
            "scale": "1",
        },
    }
    (OUTPUT / f"{name}.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    print(f"{name}: {len(frames)} frames, {atlas.width}x{atlas.height}")


def write_boss_atlas(name, sources):
    images = {}
    source_frames = {}
    for frame_name, source_name in sources.items():
        for suffix in ("", "_light"):
            sheet_name = source_name + ("-light" if suffix else "")
            directory = atlas_directory(sheet_name)
            data = json.loads((directory / f"{sheet_name}.json").read_text(encoding="utf-8"))
            key = frame_name + suffix
            frame_data = data["frames"][key]
            region = frame_data["frame"]
            box = (region["x"], region["y"], region["x"] + region["w"], region["y"] + region["h"])
            with Image.open(directory / f"{sheet_name}.png") as source:
                images[key] = source.convert("RGBA").crop(box)
            source_frames[key] = frame_data
    atlas, positions = pack(images, width=1024)
    frames = {
        key: {**source_frames[key], "frame": positions[key]["frame"]}
        for key in images
    }
    atlas.save(OUTPUT / f"{name}.png", optimize=True)
    metadata = {
        "frames": frames,
        "meta": {
            "app": "Zyrion local sprite preparation",
            "image": f"{name}.png",
            "format": "RGBA8888",
            "size": {"w": atlas.width, "h": atlas.height},
            "scale": "1",
        },
    }
    (OUTPUT / f"{name}.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    print(f"{name}: {len(frames)} frames, {atlas.width}x{atlas.height}")


def prepare_frame(source, config, frame):
    left, top, right, bottom = config["frames"][frame]
    if not (0 <= left < right <= source.width and 0 <= top < bottom <= source.height):
        raise ValueError(f"Frame outside source image: {frame}")
    crop = source.crop((left, top, right, bottom))
    if config.get("reference_player"):
        return prepare_reference_player(crop)
    if config.get("black_matte"):
        return remove_black_background(crop)
    if config.get("matte") == "gray":
        image = remove_gray_background(crop)
        if config.get("trim"):
            bounds = image.getchannel("A").getbbox()
            if bounds is None:
                raise ValueError(f"Prepared frame is empty: {frame}")
            image = image.crop(bounds)
        return image
    if config.get("background"):
        return prepare_background(crop)
    holes = list(config.get("hole_points", {}).get(frame, ()))
    if frame in config.get("holes", []):
        holes.append((crop.width // 2, crop.height // 2))
    image = remove_background(crop, holes, config.get("opaque_regions", {}).get(frame, ()))
    if config.get("soften"):
        image = ImageEnhance.Color(image).enhance(0.5).filter(ImageFilter.GaussianBlur(1.2))
    if frame in config.get("isolated", []):
        image = isolate_sprite(image)
    polygon = config.get("clips", {}).get(frame)
    if polygon:
        mask = Image.new("L", image.size)
        ImageDraw.Draw(mask).polygon(polygon, fill=255)
        image.putalpha(ImageChops.multiply(image.getchannel("A"), mask))
    pivot = config.get("pivots", {}).get(frame)
    if pivot:
        image = center_pivot(image, pivot)
    rotation = config.get("rotations", {}).get(frame, 0)
    if rotation:
        image = image.rotate(rotation, resample=Image.Resampling.BICUBIC, expand=True)
    size = config.get("sizes", {}).get(frame)
    if size:
        image = image.resize(size, Image.Resampling.LANCZOS)
    return image


def write_antarctic_fleet():
    atlas_path = SOURCE_ATLASES / "antarctic-fleet.png"
    with Image.open(atlas_path) as atlas_image:
        atlas = atlas_image.convert("RGBA")
    definitions = {
        "scout": (0, 0, 80, 208),
        "fighter": (101, 18, 253, 215),
        "heavy": (287, 13, 547, 291),
        "bomber": (766, 325, 1013, 523),
        "turret_ring": (830, 40, 1010, 285),
        "turret_head": (830, 40, 1010, 285),
        "antarctic_boss": (17, 344, 407, 1003),
    }
    frames = {}
    for name, box in definitions.items():
        component = atlas.crop(box)
        if component.getchannel("A").getbbox() is None:
            raise ValueError(f"Antarctic fleet frame is empty: {name}")
        left, top, right, bottom = box
        frames[name] = {
            "frame": {"x": left, "y": top, "w": right - left, "h": bottom - top},
            "rotated": False,
            "trimmed": False,
            "sourceSize": {"w": right - left, "h": bottom - top},
            "spriteSourceSize": {"x": 0, "y": 0, "w": right - left, "h": bottom - top},
        }
    data = {
        "frames": frames,
        "meta": {
            "app": "Zyrion local sprite preparation",
            "image": "antarctic-fleet.png",
            "format": "RGBA8888",
            "size": {"w": atlas.width, "h": atlas.height},
            "scale": "1",
        },
    }
    (SOURCE_ATLASES / "antarctic-fleet.json").write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description="Prepare selected sprite sheets, or all sheets when none are specified.")
    parser.add_argument("sheets", nargs="*", metavar="SHEET")
    args = parser.parse_args()
    unknown = [name for name in args.sheets if name not in ("combat-weapon", "antarctic-fleet", "main-fleet", "main-ground")
               and name not in BOSS_ATLASES
               and name not in SHEETS and name not in COMPOSITES
               and name.removesuffix("-light") not in LIGHT_ATLASES]
    if unknown:
        parser.error(f"Unknown sprite sheets: {', '.join(unknown)}")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    selected = args.sheets or RUNTIME_SHEETS + SOURCE_SHEETS
    main_atlases = tuple(item for item in selected if item in ("main-fleet", "main-ground"))
    boss_atlases = tuple(item for item in selected if item in BOSS_ATLASES)
    selected = tuple(item for item in selected if item not in main_atlases and item not in boss_atlases)
    if "combat-weapon" in selected:
        write_combat_weapon_atlas()
        selected = tuple(item for item in selected if item != "combat-weapon")
    if "antarctic-fleet" in selected or "antarctic-fleet-light" in selected:
        write_antarctic_fleet()
        selected = tuple(item for item in selected if item != "antarctic-fleet")
    for name in tuple(selected):
        if name.removesuffix("-light") in LIGHT_ATLASES:
            write_light_atlas(name.removesuffix("-light"))
            selected = tuple(item for item in selected if item != name)
    for name in selected:
        images = {}
        trims = {}
        members = COMPOSITES.get(name, (name,))
        for member in members:
            config = SHEETS[member]
            default_source = config.get("source", member)
            member_images = {}
            for frame in config["frames"]:
                source_name = config.get("sources", {}).get(frame, default_source)
                source_filename = source_name if Path(source_name).suffix else f"{source_name}.jpg"
                source_dir = ROOT / "plan" if config.get("source_dir") == "plan" else SOURCE_IMAGES
                with Image.open(source_dir / source_filename) as source:
                    member_images[frame] = prepare_frame(source, config, frame)
            for frame in config.get("masks", []):
                member_images[f"{frame}_light"] = light_mask(member_images[frame])
            if config.get("adaptive_masks"):
                for frame in config["frames"]:
                    member_images[f"{frame}_light"] = adaptive_light_mask(member_images[frame])
            if "reference_weapon_layers" in config:
                with Image.open(SOURCE_IMAGES / config["reference_weapon_layers"]) as source:
                    for frame, canvas in prepare_reference_weapon_layers(source.convert("RGB")).items():
                        bbox = canvas.getchannel("A").getbbox()
                        if bbox is None:
                            raise ValueError(f"Prepared frame is empty: {frame}")
                        trims[frame] = (canvas.width, canvas.height, bbox[0], bbox[1])
                        member_images[frame] = canvas.crop(bbox)
            for frame in config.get("prepared", ()):
                with Image.open(SOURCE_IMAGES / f"{frame}.png") as source:
                    canvas = source.convert("RGBA")
                if name == "player-core":
                    expanded = Image.new("RGBA", member_images["player"].size)
                    expanded.paste(canvas, (0, 0))
                    canvas = expanded
                bbox = canvas.getchannel("A").getbbox()
                if bbox is None:
                    raise ValueError(f"Prepared frame is empty: {frame}")
                trims[frame] = (canvas.width, canvas.height, bbox[0], bbox[1])
                member_images[frame] = canvas.crop(bbox)
            overlaps = images.keys() & member_images.keys()
            if overlaps:
                raise ValueError(f"Frame names overlap while composing {name}: {', '.join(sorted(overlaps))}")
            images.update(member_images)
        background = len(images) == 1 and len(members) == 1 and SHEETS[members[0]].get("background")
        if background:
            frame_name, atlas = next(iter(images.items()))
            frames = {
                frame_name: {
                    "frame": {"x": 0, "y": 0, "w": atlas.width, "h": atlas.height},
                    "rotated": False,
                    "trimmed": False,
                    "sourceSize": {"w": atlas.width, "h": atlas.height},
                    "spriteSourceSize": {"x": 0, "y": 0, "w": atlas.width, "h": atlas.height},
                },
            }
        else:
            atlas, frames = pack(images, trims=trims)
        directory = atlas_directory(name)
        atlas.save(directory / f"{name}.png", optimize=True)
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
        if name in SHEETS and SHEETS[name].get("black_matte"):
            data["animations"] = {"explosion": list(frames)}
        (directory / f"{name}.json").write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        print(f"{name}: {len(frames)} frames, {atlas.width}x{atlas.height}")

    if "main-fleet" in main_atlases:
        write_main_atlas("main-fleet", {
            name: "neon-forge-fleet" for name in ("scout", "fighter", "heavy", "bomber", "turret_head")
        })
    if "main-ground" in main_atlases:
        write_main_atlas("main-ground", {
            **{name: "terrain-combat" for name in (
                "platform", "gate_left", "gate_right", "gate_wreck_left", "gate_wreck_right",
            )},
            "cannon_wreck": "destroyed_cannon_01",
        })
    for name in boss_atlases:
        write_boss_atlas(name, BOSS_ATLASES[name])


if __name__ == "__main__":
    main()
