"""Outlines of a word in a variable font, as one SVG path. Needs fonttools and brotli.

python3 scripts/outline.py FONT WORD WEIGHT
"""
import json
import sys

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

path, word, weight = sys.argv[1:]
font = instantiateVariableFont(TTFont(path), {"wght": float(weight)})
glyphs, cmap, metrics = font.getGlyphSet(), font.getBestCmap(), font["hmtx"]
pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
x = 0
for letter in word:
    name = cmap[ord(letter)]
    glyphs[name].draw(TransformPen(pen, (1, 0, 0, 1, x, 0)))
    # The same slight tightening as the titles of the site.
    x += metrics[name][0] - round(font["head"].unitsPerEm * 0.005)
print(json.dumps({"d": pen.getCommands(), "width": x, "units": font["head"].unitsPerEm}))
