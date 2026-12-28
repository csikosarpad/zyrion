import json
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image, ImageDraw

import prepare_sprites
from prepare_sprites import (
    BOSS_ATLASES, COMPOSITES, ROOT, RUNTIME_SHEETS, SHEETS, SOURCE_ATLASES, SOURCE_IMAGES, adaptive_light_mask,
    blend_wrap_seam, center_pivot, floor_light_mask, isolate_sprite, light_mask,
    pack, prepare_frame, prepare_main_scout, remove_background, remove_black_background, remove_gray_background,
)


class SpritePreparationTests(unittest.TestCase):
    def test_special_aircraft_are_isolated_from_the_exploded_parts(self):
        config = SHEETS["raider-special-fleet"]
        atlas_path = ROOT / "src" / "assets" / "sprites" / "raider-special-fleet"
        data = json.loads(atlas_path.with_suffix(".json").read_text(encoding="utf-8"))
        self.assertEqual(set(data["frames"]), {"raider", "backstabber", "hook"})
        self.assertEqual(data["meta"]["scale"], "1")
        with Image.open(SOURCE_IMAGES / config["source"]) as artwork, \
                Image.open(atlas_path.with_suffix(".png")) as atlas:
            self.assertLessEqual(max(atlas.size), 2048)
            for name in ("raider", "backstabber", "hook"):
                with self.subTest(name=name):
                    image = prepare_frame(artwork, config, name)
                    alpha = image.getchannel("A")
                    self.assertGreater(sum(value > 0 for value in alpha.get_flattened_data()), 1000)
                    for point in ((0, 0), (image.width - 1, 0),
                                  (0, image.height - 1), (image.width - 1, image.height - 1)):
                        self.assertEqual(alpha.getpixel(point), 0)
                    frame = data["frames"][name]["frame"]
                    x, y, width, height = (frame[key] for key in ("x", "y", "w", "h"))
                    self.assertEqual(atlas.crop((x, y, x + width, y + height)).tobytes(), image.tobytes())

    def test_composite_atlases_have_unique_frames_and_stay_within_texture_limits(self):
        for composite, members in COMPOSITES.items():
            with self.subTest(composite=composite):
                frame_areas = {}
                images = {}
                for member in members:
                    config = SHEETS[member]
                    member_frame_names = set(config["frames"])
                    member_frame_names.update(f"{frame}_light" for frame in config.get("masks", []))
                    self.assertFalse(images.keys() & member_frame_names)
                    for frame in config["frames"]:
                        default_source = config.get("source", member)
                        source_name = config.get("sources", {}).get(frame, default_source)
                        with Image.open(SOURCE_IMAGES / f"{source_name}.jpg") as source:
                            image = prepare_frame(source, config, frame)
                        images[frame] = image
                        frame_areas[frame] = image.width * image.height
                    for frame in config.get("masks", []):
                        images[f"{frame}_light"] = light_mask(images[frame])
                atlas, _ = pack(images)
                self.assertLessEqual(atlas.width, 2048)
                self.assertLessEqual(atlas.height, 2048)

    def test_default_sprite_generation_contains_only_runtime_atlases(self):
        configured = set(SHEETS) | set(COMPOSITES) | set(BOSS_ATLASES) | {
            "combat-weapon", "neon-forge-fleet-light",
            "antarctic-fleet", "antarctic-fleet-light", "main-fleet", "main-ground",
        }
        self.assertTrue(set(RUNTIME_SHEETS) <= configured)
        self.assertNotIn("ship_explosion_sprite_03", RUNTIME_SHEETS)
        self.assertNotIn("ships_sprite_01", RUNTIME_SHEETS)

    def test_packages_are_trimmed_and_removed_from_gray_matte(self):
        source = Image.new("RGB", (32, 32), (150, 150, 145))
        drawing = ImageDraw.Draw(source)
        drawing.rectangle((8, 8, 23, 23), fill=(35, 40, 45))
        result = remove_gray_background(source)
        self.assertEqual(result.getpixel((0, 0))[3], 0)
        self.assertEqual(result.getpixel((16, 16))[3], 255)

        config = SHEETS["packages"]
        with Image.open(ROOT / "plan" / "packages.png") as artwork:
            for name in config["frames"]:
                with self.subTest(package=name):
                    image = prepare_frame(artwork, config, name)
                    left, top, right, bottom = config["frames"][name]
                    self.assertLessEqual(image.width, right - left)
                    self.assertLess(image.height, bottom - top)
                    for point in ((0, 0), (image.width - 1, 0),
                                  (0, image.height - 1), (image.width - 1, image.height - 1)):
                        self.assertEqual(image.getpixel(point)[3], 0)

    def test_boss_atlases_preserve_original_frames_and_light_layers(self):
        directory = ROOT / "src" / "assets" / "sprites"
        for atlas_name, bosses in BOSS_ATLASES.items():
            with self.subTest(atlas=atlas_name):
                data = json.loads((directory / f"{atlas_name}.json").read_text(encoding="utf-8"))
                self.assertLessEqual(len(bosses), 3)
                self.assertEqual(len(data["frames"]), 2 * len(bosses))
                self.assertLessEqual(data["meta"]["size"]["w"], 2048)
                self.assertLessEqual(data["meta"]["size"]["h"], 2048)
                with Image.open(directory / f"{atlas_name}.png") as atlas:
                    for boss, source_name in bosses.items():
                        for suffix in ("", "_light"):
                            key = boss + suffix
                            sheet = source_name + ("-light" if suffix else "")
                            source_data = json.loads((SOURCE_ATLASES / f"{sheet}.json").read_text(encoding="utf-8"))
                            old = source_data["frames"][key]
                            new = data["frames"][key]
                            self.assertEqual(old["sourceSize"], new["sourceSize"])
                            self.assertEqual(old["spriteSourceSize"], new["spriteSourceSize"])
                            self.assertEqual(old["trimmed"], new["trimmed"])
                            def crop(image, frame):
                                x, y, w, h = (frame["frame"][key] for key in ("x", "y", "w", "h"))
                                return image.convert("RGBA").crop((x, y, x + w, y + h)).tobytes()
                            with Image.open(SOURCE_ATLASES / f"{sheet}.png") as source:
                                self.assertEqual(crop(source, old), crop(atlas, new), key)

    def test_shared_atlases_regenerate_from_archived_sources(self):
        runtime = ROOT / "src" / "assets" / "sprites"
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp)
            for suffix in ("png", "json"):
                shutil.copyfile(runtime / f"terrain-combat.{suffix}", output / f"terrain-combat.{suffix}")
            with patch.object(prepare_sprites, "OUTPUT", output):
                prepare_sprites.write_main_atlas("main-fleet", {
                    name: "neon-forge-fleet"
                    for name in ("scout", "fighter", "heavy", "bomber", "turret_head")
                })
                prepare_sprites.write_main_atlas("main-ground", {
                    **{name: "terrain-combat" for name in (
                        "platform", "gate_left", "gate_right", "gate_wreck_left", "gate_wreck_right",
                    )},
                    "cannon_wreck": "destroyed_cannon_01",
                })
                for name, sources in BOSS_ATLASES.items():
                    prepare_sprites.write_boss_atlas(name, sources)
            for name in ("main-fleet", "main-ground", *BOSS_ATLASES):
                with self.subTest(atlas=name):
                    self.assertEqual(
                        json.loads((runtime / f"{name}.json").read_text(encoding="utf-8")),
                        json.loads((output / f"{name}.json").read_text(encoding="utf-8")),
                    )
                    with Image.open(runtime / f"{name}.png") as expected, Image.open(output / f"{name}.png") as actual:
                        self.assertEqual(expected.convert("RGBA").tobytes(), actual.convert("RGBA").tobytes())

    def test_main_scout_mask_is_neutral_and_confined_to_the_source(self):
        source = Image.new("RGBA", (72, 132), (80, 160, 100, 255))
        source.putpixel((36, 10), (0, 0, 0, 0))
        body, mask = prepare_main_scout(source)
        red, green, blue, _ = body.getpixel((20, 40))
        self.assertEqual((red, green), (green, blue))
        self.assertEqual(body.getchannel("A").tobytes(), source.getchannel("A").tobytes())
        self.assertGreater(mask.getpixel((20, 40))[3], 0)
        self.assertEqual(mask.getpixel((36, 10))[3], 0)
        self.assertEqual(mask.getpixel((0, 70))[3], 0)

    def test_main_atlases_pair_aligned_nonempty_masks_with_each_body(self):
        atlas_names = {
            "main-fleet": ("scout", "fighter", "heavy", "bomber", "turret_head"),
            "main-ground": ("platform", "gate_left", "gate_right",
                            "gate_wreck_left", "gate_wreck_right", "cannon_wreck"),
        }
        directory = ROOT / "src" / "assets" / "sprites"
        for atlas_name, names in atlas_names.items():
            data = json.loads((directory / f"{atlas_name}.json").read_text(encoding="utf-8"))
            with Image.open(directory / f"{atlas_name}.png") as atlas:
                for name in names:
                    with self.subTest(atlas=atlas_name, frame=name):
                        body = data["frames"][name]
                        mask = data["frames"][f"{name}_mask"]
                        self.assertEqual(body["sourceSize"], mask["sourceSize"])
                        self.assertEqual(body["spriteSourceSize"], mask["spriteSourceSize"])
                        self.assertEqual(body["frame"]["w"], mask["frame"]["w"])
                        self.assertEqual(body["frame"]["h"], mask["frame"]["h"])
                        regions = []
                        for item in (body, mask):
                            frame = item["frame"]
                            x, y, width, height = (frame[key] for key in ("x", "y", "w", "h"))
                            regions.append(atlas.crop((x, y, x + width, y + height)).getchannel("A"))
                        self.assertIsNotNone(regions[1].getbbox())
                        self.assertTrue(all(mask_alpha <= body_alpha for body_alpha, mask_alpha
                                            in zip(*[region.get_flattened_data() for region in regions])))

    def test_level_structures_resolve_to_runtime_atlas_frame_names(self):
        structure_frames = {
            "platform": "platform",
            "ventRound": "vent_round",
            "ventSquare": "vent_square",
            "panel": "dock_panel",
            "arrows": "arrow_cyan",
        }
        atlas = json.loads(
            (ROOT / "src" / "assets" / "sprites" / "terrain-combat.json").read_text(encoding="utf-8")
        )
        for level_kind, frame in structure_frames.items():
            with self.subTest(level_kind=level_kind):
                self.assertIn(frame, atlas["frames"])
                self.assertIn(f"{frame}_light", atlas["frames"])

    def test_player_core_contains_only_hangar_frames_from_shared_sources(self):
        config = SHEETS["player-core"]
        prepared = {}
        for frame in config["frames"]:
            source_name = config.get("sources", {}).get(frame, config["source"])
            source_filename = source_name if Path(source_name).suffix else f"{source_name}.jpg"
            with Image.open(SOURCE_IMAGES / source_filename) as source:
                prepared[frame] = prepare_frame(source, config, frame)
        prepared["player_light"] = light_mask(prepared["player"])
        atlas, frames = pack(prepared)
        self.assertEqual(set(frames), {"player", "player_light"})
        self.assertEqual(prepared["player"].size, (325, 420))
        self.assertLessEqual(atlas.width, 1024)
        self.assertLessEqual(atlas.height, 1024)

    def test_wreck_frames_preserve_art_and_clear_white_matte(self):
        examples = (
            ("terrain-features-sprites", "destroyed_gate_01", "gate_wreck_left", (164, 203)),
            ("terrain-features-sprites", "destroyed_gate_01", "gate_wreck_right", (164, 203)),
            ("destroyed_cannon_01", "destroyed_cannon_01", "cannon_wreck", (170, 256)),
            ("destroyed_cannon_01", "destroyed_cannon_01", "cannon_wreck_red", (184, 256)),
        )
        for sheet, source_name, frame, size in examples:
            with self.subTest(frame=frame), Image.open(SOURCE_IMAGES / f"{source_name}.jpg") as source:
                image = prepare_frame(source, SHEETS[sheet], frame)
                self.assertEqual(image.size, size)
                self.assertEqual(image.getpixel((0, 0))[3], 0)
                self.assertEqual(image.getpixel((image.width // 2, image.height // 2))[3], 255)
                if frame == "gate_wreck_right":
                    self.assertLess(image.getpixel((20, 121))[3], 80)

    def test_black_explosion_matte_and_grid_are_removed_without_losing_the_core(self):
        source = Image.new("RGB", (16, 16), "black")
        drawing = ImageDraw.Draw(source)
        drawing.rectangle((0, 0, 15, 15), outline="white", width=2)
        drawing.point((8, 8), fill="white")
        drawing.point((7, 8), fill=(10, 20, 30))
        result = remove_black_background(source)
        self.assertEqual(result.size, source.size)
        self.assertEqual(result.getpixel((0, 0))[3], 0)
        self.assertEqual(result.getpixel((4, 4))[3], 0)
        self.assertEqual(result.getpixel((8, 8)), (255, 255, 255, 255))
        self.assertGreater(result.getpixel((7, 8))[3], 0)
        self.assertLess(result.getpixel((7, 8))[3], 255)

    def test_explosion_frames_keep_a_shared_center_and_transparent_edges(self):
        for name in ("ship_explosion_sprite_01", "ship_explosion_sprite_02",
                     "ship_explosion_sprite_03", "terrain_explosion_sprite_01"):
            with self.subTest(name=name), Image.open(SOURCE_IMAGES / f"{name}.jpg") as source:
                config = SHEETS[name]
                self.assertEqual(len(config["frames"]), 16)
                for frame in config["frames"]:
                    image = prepare_frame(source, config, frame)
                    self.assertEqual(image.size, (256, 256))
                    self.assertEqual(image.getpixel((0, 128))[3], 0)
                    self.assertEqual(image.getpixel((128, 0))[3], 0)
                    self.assertEqual(image.getpixel((255, 128))[3], 0)
                    self.assertEqual(image.getpixel((128, 255))[3], 0)
                first = prepare_frame(source, config, "frame_00")
                self.assertEqual(first.getpixel((128, 128))[3], 255)

    def test_cloud_frames_have_transparent_matte_and_open_gaps_between_wisps(self):
        config = SHEETS["terrain-clouds-sprites-01"]
        with Image.open(SOURCE_IMAGES / "terrain-clouds-sprites-01.jpg") as source:
            for name in config["frames"]:
                result = prepare_frame(source, config, name)
                self.assertEqual(result.getpixel((0, 0))[3], 0)
                self.assertEqual(result.getchannel("A").getextrema(), (0, 255))
                if name == "cloud_wisp":
                    for point in config["hole_points"][name]:
                        self.assertLess(result.getpixel(point)[3], 160)

    def test_terrain_backgrounds_are_opaque_dark_and_match_at_the_vertical_wrap(self):
        for name in ("neon-forge-floor", "crystal-rift-floor", "magma-core-floor"):
            with self.subTest(name=name):
                config = SHEETS[name]
                with Image.open(SOURCE_IMAGES / f"{config['source']}.jpg") as source:
                    result = prepare_frame(source, config, "floor")
                self.assertEqual(result.size, (720, 1152))
                self.assertEqual(result.getchannel("A").getextrema(), (255, 255))
                self.assertEqual(result.crop((0, 0, 720, 1)).tobytes(),
                                 result.crop((0, 1151, 720, 1152)).tobytes())
                self.assertLessEqual(max(high for _, high in result.getextrema()[:3]), 120)

    def test_floor_light_mask_preserves_size_and_colored_neon(self):
        source = Image.new("RGB", (20, 20), (20, 20, 20))
        ImageDraw.Draw(source).rectangle((4, 4, 15, 15), fill=(40, 220, 230))
        result = floor_light_mask(source)
        self.assertEqual(result.size, source.size)
        self.assertEqual(result.getpixel((0, 0))[3], 0)
        self.assertGreater(result.getpixel((10, 10))[3], 0)

    def test_wrap_blending_keeps_an_exact_matching_first_and_last_row(self):
        source = Image.new("RGB", (32, 80))
        drawing = ImageDraw.Draw(source)
        for row in range(source.height):
            drawing.line((0, row, source.width, row), fill=(row * 3, 10, 255 - row * 2))
        result = blend_wrap_seam(source)
        self.assertEqual(
            result.crop((0, 0, result.width, 1)).tobytes(),
            result.crop((0, result.height - 1, result.width, result.height)).tobytes(),
        )

    def test_adaptive_light_mask_keeps_red_and_green_neon(self):
        for color in ((240, 35, 30), (35, 240, 90)):
            with self.subTest(color=color):
                source = Image.new("RGBA", (12, 12), (20, 20, 20, 255))
                drawing = ImageDraw.Draw(source)
                drawing.rectangle((4, 4, 7, 7), fill=(*color, 255))
                result = adaptive_light_mask(source)
                self.assertEqual(result.size, source.size)
                self.assertGreater(result.getpixel((5, 5))[3], 0)

    def test_ring_sentinel_side_windows_have_no_white_matte_and_the_core_stays_bright(self):
        with Image.open(SOURCE_IMAGES / "ship_04.jpg") as source:
            result = prepare_frame(source, SHEETS["ship_04"], "sentinel")
        for point in [(151, 281), (467, 258), (472, 373), (394, 453), (214, 443)]:
            self.assertEqual(result.getpixel(point)[3], 0)
        self.assertEqual(result.getpixel((315, 281))[3], 255)
        self.assertGreater(min(result.getpixel((315, 281))[:3]), 235)

    def test_multiple_ring_windows_are_transparent_but_the_white_core_is_preserved(self):
        source = Image.new("RGB", (22, 14), "white")
        drawing = ImageDraw.Draw(source)
        drawing.rectangle((2, 2, 19, 11), fill=(30, 40, 50))
        drawing.rectangle((4, 4, 7, 9), fill="white")
        drawing.rectangle((14, 4, 17, 9), fill="white")
        drawing.point((10, 7), fill="white")
        result = prepare_frame(source, {
            "frames": {"ring": (0, 0, 22, 14)},
            "hole_points": {"ring": [(5, 5), (15, 5)]},
        }, "ring")
        self.assertEqual(result.getpixel((5, 5))[3], 0)
        self.assertEqual(result.getpixel((15, 5))[3], 0)
        self.assertEqual(result.getpixel((10, 7)), (255, 255, 255, 255))

    def test_rotated_turret_frame_keeps_its_mount_centered_and_its_barrel(self):
        source = Image.new("RGB", (10, 10), "white")
        drawing = ImageDraw.Draw(source)
        drawing.rectangle((3, 5, 7, 9), fill=(30, 40, 50))
        drawing.line((5, 1, 5, 8), fill=(150, 30, 40), width=2)
        result = prepare_frame(source, {
            "frames": {"head": (0, 0, 10, 10)},
            "pivots": {"head": (5, 8)}, "rotations": {"head": 90},
        }, "head")
        self.assertEqual(result.size, (16, 10))
        self.assertEqual(result.getpixel((8, 4)), (150, 30, 40, 255))
        self.assertEqual(result.getpixel((1, 4)), (150, 30, 40, 255))

    def test_white_background_and_halo_removed_but_enclosed_highlight_preserved(self):
        source = Image.new("RGB", (12, 12), "white")
        drawing = ImageDraw.Draw(source)
        drawing.rectangle((3, 3, 8, 8), fill=(30, 40, 50))
        drawing.point((5, 5), fill="white")
        drawing.point((1, 1), fill=(220, 255, 255))
        result = remove_background(source)
        self.assertEqual(result.getpixel((0, 0)), (0, 0, 0, 0))
        self.assertEqual(result.getpixel((1, 1)), (0, 255, 255, 35))
        self.assertEqual(result.getpixel((5, 5)), (255, 255, 255, 255))
        self.assertEqual(result.getpixel((4, 4)), (30, 40, 50, 255))

    def test_shield_center_can_be_transparent_without_removing_ring(self):
        source = Image.new("RGB", (15, 15), "white")
        ImageDraw.Draw(source).ellipse((3, 3, 11, 11), outline=(20, 80, 100), width=2)
        result = remove_background(source, [(7, 7)])
        self.assertEqual(result.getpixel((7, 7))[3], 0)
        self.assertEqual(result.getpixel((7, 3))[3], 255)

    def test_edge_connected_beam_highlight_is_opaque_without_restoring_the_matte(self):
        source = Image.new("RGB", (12, 12), "white")
        drawing = ImageDraw.Draw(source)
        drawing.line((0, 4, 11, 4), fill=(200, 40, 50))
        drawing.line((0, 6, 11, 6), fill=(200, 40, 50))
        result = remove_background(source, opaque_region=[(0, 4), (11, 4), (11, 6), (0, 6)])
        self.assertEqual(result.getpixel((6, 5)), (255, 255, 255, 255))
        self.assertEqual(result.getpixel((0, 5))[3], 255)
        self.assertEqual(result.getpixel((6, 0))[3], 0)

    def test_packed_frames_keep_alpha_and_have_separate_bounds(self):
        image = Image.new("RGBA", (16, 20), (40, 80, 120, 127))
        atlas, frames = pack({"first": image, "second": image.copy()})
        first = frames["first"]["frame"]
        second = frames["second"]["frame"]
        self.assertGreater(second["x"], first["x"] + first["w"])
        self.assertEqual(atlas.getpixel((first["x"], first["y"]))[3], 127)
        self.assertEqual(atlas.getpixel((0, 0))[3], 0)

    def test_neighboring_sprite_fragment_is_not_included(self):
        image = Image.new("RGBA", (16, 16))
        drawing = ImageDraw.Draw(image)
        drawing.rectangle((5, 5, 11, 11), fill=(40, 50, 60, 255))
        drawing.rectangle((0, 0, 2, 3), fill=(255, 0, 0, 255))
        result = isolate_sprite(image)
        self.assertEqual(result.getpixel((1, 1))[3], 0)
        self.assertEqual(result.getpixel((8, 8))[3], 255)

    def test_turret_pivot_is_centered_without_cropping_the_barrels(self):
        image = Image.new("RGBA", (12, 18))
        image.putpixel((6, 15), (255, 100, 0, 255))
        image.putpixel((2, 0), (30, 40, 50, 255))
        result = center_pivot(image, (6, 15))
        self.assertEqual(result.size, (12, 30))
        self.assertEqual(result.getpixel((result.width // 2, result.height // 2)), (255, 100, 0, 255))
        self.assertEqual(result.getpixel((2, 0)), (30, 40, 50, 255))
        self.assertEqual(result.getpixel((0, 29))[3], 0)
        with self.assertRaisesRegex(ValueError, "Pivot outside"):
            center_pivot(image, (12, 15))


if __name__ == "__main__":
    unittest.main()
