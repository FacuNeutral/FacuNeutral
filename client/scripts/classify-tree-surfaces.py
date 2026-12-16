"""Derive fallback face colors and recoloring labels from the author's OBJ/UVs."""
import json
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1] / 'app/iagro/use-cases/canvas/models/tree'
image = Image.open(root / 'tree-model.jpg').convert('RGB')
width, height = image.size
uvs = []
vertices, faces = [], []
kinds, colors = [], []
for line in (root / 'tree-model.obj').read_text().splitlines():
    fields = line.split()
    if not fields:
        continue
    if fields[0] == 'v':
        vertices.append(tuple(map(float, fields[1:4])))
    elif fields[0] == 'vt':
        uvs.append(tuple(map(float, fields[1:3])))
    elif fields[0] == 'f':
        corners = [uvs[int(corner.split('/')[1]) - 1] for corner in fields[1:]]
        indices = [int(corner.split('/')[0]) - 1 for corner in fields[1:]]
        # Match OBJLoader's fan triangulation, including any polygon faces.
        for index in range(1, len(corners) - 1):
            faces.append((indices[0], indices[index], indices[index + 1]))
            triangle = [corners[0], corners[index], corners[index + 1]]
            u = sum(corner[0] for corner in triangle) / 3
            v = sum(corner[1] for corner in triangle) / 3
            rgb = image.getpixel((max(0, min(width - 1, round(u * (width - 1)))),
                                  max(0, min(height - 1, round((1 - v) * (height - 1))))))
            r, g, b = rgb
            kind = 'leaf' if g > r * 1.08 and g > b * 1.25 else 'fruit' if r > g * 2.6 and r > b * 1.7 else 'wood'
            kinds.append(kind)
            colors.append(rgb)
# Fruit surfaces are disconnected shells in this asset. Weld positional UV-seam
# duplicates, then classify whole shells so pale highlights never remain red.
parents = list(range(len(vertices)))
def find(index):
    while parents[index] != index:
        parents[index] = parents[parents[index]]
        index = parents[index]
    return index

def union(a, b):
    parents[find(a)] = find(b)

welded = {}
for index, vertex in enumerate(vertices):
    if vertex in welded:
        union(index, welded[vertex])
    else:
        welded[vertex] = index
for a, b, c in faces:
    union(a, b)
    union(a, c)
shells = {}
for index, face in enumerate(faces):
    shells.setdefault(find(face[0]), []).append(index)
fruit_faces = [0] * len(faces)
for shell in shells.values():
    if sum(kinds[index] == 'fruit' for index in shell) > len(shell) * 0.5:
        for index in shell:
            fruit_faces[index] = 1
            kinds[index] = 'fruit'
(root / 'tree-surfaces.json').write_text(json.dumps({'kinds': kinds, 'colors': colors, 'fruitFaces': fruit_faces}, separators=(',', ':')) + '\n')
print(f'Classified {len(kinds)} faces: {kinds.count("leaf")} leaves, {kinds.count("fruit")} fruit, {kinds.count("wood")} wood.')
