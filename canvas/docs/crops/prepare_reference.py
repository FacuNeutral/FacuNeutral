"""Crop the two isolated props without titles for deterministic reference review."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent
source = root.parents[1] / "assets/reference-render/objetcs/templetes/08-crops.png"
image = Image.open(source)
image.crop((25, 180, 750, 820)).save(root / "round-reference.png")
image.crop((755, 95, 1525, 820)).save(root / "long-reference.png")
