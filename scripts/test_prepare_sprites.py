import unittest

from PIL import Image, ImageDraw

from prepare_sprites import isolate_sprite, pack, remove_background


class SpritePreparationTests(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()
