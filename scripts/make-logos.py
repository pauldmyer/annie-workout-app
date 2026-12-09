#!/usr/bin/env python3
"""
Annie's official logos (brand/official/, from her graphic designer, Dec 8 2026) → the app's SVGs.

    python3 scripts/make-logos.py          # needs ghostscript (gs) and pdftocairo (poppler)

Writes, from the designer's EPS files (vector, unchanged shapes):
  public/brand/annie-logo-vert.svg        stacked: triangle, "Annie", "eats and exercises" (sign-in)
  public/brand/annie-logo-hrztl.svg       side by side (headers, loading)
  public/brand/annie-logo-*-dark.svg      the same for dark mode: cream "Annie" (like her website's footer)
  public/brand/annie-mark.svg             the triangle alone, its exact path: the one source for every
                                          app icon (npm run icons, scripts/make-icons.ts)

Colours: the designer's files are CMYK; on screen we use her website's RGB versions of them
(Annie-logo-hrztl-540x150.png on annieeatsandexercises.com): triangle #9fba9d, "Annie" #1e3218,
"eats and exercises" #597153. Coordinates are rounded to 0.01 of a point (invisible at any size).
"""
import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'brand' / 'official'
OUT = ROOT / 'public' / 'brand'

# The converter's CMYK → RGB guesses (by their first percentage) → the website's colours.
MARK, INK, SCRIPT = '#9fba9d', '#1e3218', '#597153'
DARK_INK, DARK_SCRIPT = '#f3efe2', '#b5cbb2'  # dark mode: cream lettering, a lighter sage script
FILLS = {'60.5': 'mark', '12.3': 'ink', '31.4': 'script'}


def rounded(d: str) -> str:
    d = re.sub(r'-?\d+\.\d+', lambda m: f'{float(m.group()):.2f}'.rstrip('0').rstrip('.'), d)
    return re.sub(r'\s+', ' ', d).replace(' Z', 'Z').strip()


def shapes(eps: Path):
    """The logo's filled paths, by role, in the EPS's own coordinates (y down, as SVG)."""
    with tempfile.TemporaryDirectory() as tmp:
        pdf, svg = Path(tmp) / 'a.pdf', Path(tmp) / 'a.svg'
        subprocess.run(['gs', '-q', '-dNOPAUSE', '-dBATCH', '-dSAFER', '-dEPSCrop', '-sDEVICE=pdfwrite', '-o', str(pdf), str(eps)], check=True)
        subprocess.run(['pdftocairo', '-svg', str(pdf), str(svg)], check=True)
        text = svg.read_text()
    w, h = (float(x) for x in re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', text).groups())
    out = []
    for attrs in re.findall(r'<path ([^>]*)/>', text):
        fill = re.search(r'fill="rgb\(([\d.]+)%', attrs)
        if not fill:
            continue  # the converter's clip rectangles
        role = FILLS[fill.group(1)[:4]]
        out.append((role, rounded(re.search(r' d="([^"]+)"', attrs).group(1))))
    return w, h, out


def logo_svg(w: float, h: float, paths, dark: bool, title: str) -> str:
    colour = {'mark': MARK, 'ink': DARK_INK if dark else INK, 'script': DARK_SCRIPT if dark else SCRIPT}
    body = ''.join(f'<path fill="{colour[r]}" d="{d}"/>' for r, d in paths)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}" role="img" aria-label="{title}">'
            f'<!-- Annie\'s official logo (brand/official/), made by scripts/make-logos.py -->{body}</svg>\n')


def mark_svg(paths) -> str:
    """The triangle alone, moved to the origin. Its exact path from the stacked logo."""
    (d,) = [d for r, d in paths if r == 'mark']
    nums = [float(x) for x in re.findall(r'-?\d+\.?\d*', d)]
    x0, y0 = min(nums[0::2]), min(nums[1::2])
    w, h = max(nums[0::2]) - x0, max(nums[1::2]) - y0
    fmt = lambda v: f'{v:.2f}'.rstrip('0').rstrip('.')
    pairs = iter(nums)
    moved = re.sub(r'-?\d+\.?\d*\s+-?\d+\.?\d*', lambda m: f'{fmt(next(pairs) - x0)} {fmt(next(pairs) - y0)}', d)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.2f} {h:.2f}">\n'
            '  <!-- Annie\'s logo mark: the triangle of her official logo, its exact path (brand/official/Annie-logo-vert.eps,\n'
            '       by scripts/make-logos.py). The one source for every icon: npm run icons (scripts/make-icons.ts). -->\n'
            f'  <path fill="{MARK}" fill-rule="nonzero" d="{moved}"/>\n</svg>\n')


OUT.mkdir(parents=True, exist_ok=True)
for name, title in [('vert', 'Annie eats and exercises'), ('hrztl', 'Annie eats and exercises')]:
    w, h, paths = shapes(SRC / f'Annie-logo-{name}.eps')
    (OUT / f'annie-logo-{name}.svg').write_text(logo_svg(w, h, paths, False, title))
    (OUT / f'annie-logo-{name}-dark.svg').write_text(logo_svg(w, h, paths, True, title))
    if name == 'vert':
        (OUT / 'annie-mark.svg').write_text(mark_svg(paths))
for f in sorted(OUT.glob('*.svg')):
    print(f'{f.relative_to(ROOT)}  {f.stat().st_size // 1024} KB')
