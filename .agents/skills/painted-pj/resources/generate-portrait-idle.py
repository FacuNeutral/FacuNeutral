"""Render registered PNG inbetweens using an explicitly authorized local deformation.

Coordinates and displacements live in a character-specific JSON configuration.
Outside the compact motion kernels and inside protected polygons, pixels are exact.
"""
import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


def render(config, source, output, count):
    rgba = np.asarray(Image.open(source).convert("RGBA"))
    height, width = rgba.shape[:2]
    if [width, height] != config["sourceSize"]:
        raise ValueError("Configuration registration differs from source dimensions")
    yy, xx = np.mgrid[:height, :width].astype(np.float64)
    dx, dy = np.zeros_like(xx), np.zeros_like(yy)
    for region in config["regions"]:
        cx, cy = region["center"]
        rx, ry = region["radius"]
        weight = np.maximum(0, 1 - ((xx - cx) / rx) ** 2 - ((yy - cy) / ry) ** 2) ** 3
        dx += weight * region["shift"][0]
        dy += weight * region["shift"][1]
    protected = Image.new("1", (width, height))
    painter = ImageDraw.Draw(protected)
    for polygon in config.get("protectedPolygons", []):
        painter.polygon([tuple(point) for point in polygon], fill=1)
    locked = np.asarray(protected)
    dx[locked], dy[locked] = 0, 0
    moving = (np.abs(dx) + np.abs(dy)) > 1e-9
    src = rgba.astype(np.float64) / 255
    src[:, :, :3] *= src[:, :, 3:4]
    output.mkdir(parents=True, exist_ok=True)
    for index in range(1, count + 1):
        amount = (1 - np.cos(np.pi * index / count)) / 2
        sx, sy = np.clip(xx - dx * amount, 0, width - 1), np.clip(yy - dy * amount, 0, height - 1)
        x0, y0 = sx.astype(int), sy.astype(int)
        x1, y1 = np.minimum(x0 + 1, width - 1), np.minimum(y0 + 1, height - 1)
        wx, wy = (sx - x0)[..., None], (sy - y0)[..., None]
        sample = (src[y0, x0] * (1 - wx) + src[y0, x1] * wx) * (1 - wy) + (src[y1, x0] * (1 - wx) + src[y1, x1] * wx) * wy
        sample[:, :, :3] = np.divide(sample[:, :, :3], sample[:, :, 3:4], out=np.zeros_like(sample[:, :, :3]), where=sample[:, :, 3:4] > 0)
        result = rgba.copy()
        result[moving] = np.clip(np.rint(sample[moving] * 255), 0, 255).astype(np.uint8)
        # Verify invariant pixels before saving each original.
        if not np.array_equal(result[~moving], rgba[~moving]):
            raise AssertionError("Stationary pixels changed")
        destination = output / f'{config["prefix"]}-{index:02d}.png'
        Image.fromarray(result).save(destination)
        yield destination


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--count", type=int, default=10)
    parser.add_argument("--test-project", type=Path, required=True)
    parser.add_argument("--character", default="farmer")
    args = parser.parse_args()
    if not 2 <= args.count <= 60:
        parser.error("count must be between 2 and 60")
    config = json.loads(args.config.read_text(encoding="utf-8"))
    project = args.test_project.resolve()
    for image in render(config, args.source, args.output, args.count):
        candidate = image.resolve().relative_to(project / "src/assets/images/chat").as_posix()
        subprocess.run(["node", "scripts/portrait-animation-test.mjs", "--character", args.character,
                        "--candidate", candidate, "--out", f".canvas-test/portraits/{image.stem}"], cwd=project, check=True)
        print(f"Original rendered and tested: {image}", flush=True)


if __name__ == "__main__":
    main()
