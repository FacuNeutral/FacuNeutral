"""Pack the supplied anchor and AI frames without deforming any portrait."""
import argparse
from pathlib import Path
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument("--source", required=True)
parser.add_argument("--generated", required=True)
parser.add_argument("--output", required=True)
parser.add_argument("--runtime", action="store_true")
parser.add_argument("--template", action="store_true")
args = parser.parse_args()
destination = Path(args.output)
destination.parent.mkdir(parents=True, exist_ok=True)
if args.runtime:
    # One uniform sheet resize, preserving every cell's shared registration.
    Image.open(args.generated).resize((1200, 600), Image.Resampling.LANCZOS).save(destination)
else:
    sheet = Image.new("RGBA", (2508, 1254)) if args.template else Image.open(args.generated).convert("RGBA").resize((2508, 1254), Image.Resampling.LANCZOS)
    anchor = Image.open(args.source).convert("RGBA").resize((627, 627), Image.Resampling.LANCZOS)
    sheet.paste(anchor, (0, 0))
    if args.template:
        for i in range(1, 8):
            sheet.paste(anchor, ((i % 4) * 627, (i // 4) * 627))
    sheet.save(destination)
print(f"Saved {destination}")
