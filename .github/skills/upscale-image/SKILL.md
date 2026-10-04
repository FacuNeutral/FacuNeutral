---
name: upscale-image
description: "Upscale low poly renders and reference images to 2K with gpt-image-2, keeping exactly the same render at higher resolution and quality. Use when the user asks to upscale, resize to 2K, enhance, sharpen or improve the resolution/quality of a render, reference image, template or asset in canvas/assets, or mentions the upscale CLI, gpt-image-2 or canvas/scripts/upscale-image.mjs."
---

# Upscale Image

Wraps the CLI at `canvas/scripts/upscale-image.mjs`, which calls OpenAI `gpt-image-2` (`images.edit`) with a fixed prompt that preserves the low poly render (composition, facets, flat shading, colors, lighting) and only improves resolution, sharpness and detail.

## Requirements

- `OPENAI_API_KEY` in the environment, or in `canvas/.env` / `canvas/.env.local`. Never commit the key or print it.
- Run from the `canvas/` folder. Inputs: PNG, JPG or WEBP.

## Workflow

1. Confirm the input path(s) exist and that `OPENAI_API_KEY` is set. If not, ask the user; do not invent a key.
2. Warn the user that each call is a paid API request (`high` quality at 2K is the most expensive). For many files, run one first and let the user check it.
3. Run the CLI:

   ```powershell
   cd canvas
   npm run upscale -- <input...> [options]
   ```

   | Option | Meaning | Default |
   | --- | --- | --- |
   | `-o, --out <dir>` | Output directory | next to the input |
   | `-s, --size <px>` | Long edge in px (256–3840) | `2048` |
   | `-q, --quality <q>` | `low`, `medium`, `high`, `auto` | `high` |
   | `-f, --format <fmt>` | `png`, `jpeg`, `webp` | `png` |
   | `-p, --prompt <text>` | Extra instructions appended to the base prompt | none |

4. Output is `<name>-2k.<format>`. The original is never overwritten. Prefer `-o` to a separate folder so upscaled files are not mixed with references.
5. Open the result and compare it with the original. If facets were smoothed or details changed, retry with `-p` (for example `"keep sharp hard-edged facets, no smoothing"`) or lower `--quality` to iterate cheaply.

## Notes

- The target size keeps the original aspect ratio (short edge rounded to a multiple of 16, ratio capped at 3:1).
- The model regenerates the image, so exact pixel fidelity is not guaranteed; always review the result before using it as a reference.
- Do not change the base prompt in the script to be less strict about preserving the render; use `-p` for per-run additions.
