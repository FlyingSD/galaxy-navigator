#!/usr/bin/env bash
# Resize planet textures to multi-res variants.
# Requires: Python 3 + Pillow (pip install Pillow)
# Usage: bash scripts/resize-textures.sh

set -euo pipefail

TEX_DIR="public/textures"

python3 -c "
from PIL import Image
import os, glob

tex_dir = '$TEX_DIR'
for ext in ('*.jpg', '*.png'):
    for f in glob.glob(os.path.join(tex_dir, ext)):
        base, fext = os.path.splitext(f)
        name = os.path.basename(base)
        if '_256' in name or '_1k' in name:
            continue
        img = Image.open(f)
        w, h = img.size

        # 256px wide (low-res)
        ratio = 256 / w
        low = img.resize((256, int(h * ratio)), Image.LANCZOS)
        low.save(f'{base}_256{fext}', quality=80)

        # 1k copy (high-res reference)
        img.save(f'{base}_1k{fext}', quality=90)

        print(f'{name}{fext}: {w}x{h} -> _256, _1k')
"

echo "Done."
