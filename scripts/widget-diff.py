#!/usr/bin/env python3
"""Pixel-compare a widget's default-size shot before vs after: widget-diff.py <before.png> <after.png>
Exit 0 and prints the share of differing pixels. Time-dependent faces differ a little; aim for ~0."""
import sys
from PIL import Image, ImageChops
a = Image.open(sys.argv[1]).convert('RGB'); b = Image.open(sys.argv[2]).convert('RGB')
if a.size != b.size:
    print(f'SIZE DIFFERS before={a.size} after={b.size}'); sys.exit(1)
d = ImageChops.difference(a, b).convert('L').point(lambda v: 255 if v > 24 else 0)
n = sum(1 for v in d.getdata() if v)
print(f'{100*n/(a.size[0]*a.size[1]):.2f}% pixels differ')
