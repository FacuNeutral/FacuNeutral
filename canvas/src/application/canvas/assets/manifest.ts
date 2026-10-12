// Source: user-provided terrain material sheets, nuevos estilo de terreno/texturas terreno.
// 1254 Ã— 1254 px. Project reference assets; no third-party license asserted.
export const meadowTextures = {
   grass: new URL("./textures/meadow-grass.png", import.meta.url).href,
   path: new URL("./textures/meadow-path.png", import.meta.url).href,
   water: new URL("./textures/meadow-water.png", import.meta.url).href,
};

// User-provided Meshy OBJ and base-color map; original dimensions and source in the adjacent JSON.
export const duckVertexColorsUrl = new URL("./models/entities/duck-vertex-colors.glb", import.meta.url).href;

// User-selected runtime OBJ and PBR textures; source files remain in models/duck.
export const duckObjAssets = {
   model: new URL("../models/duck/duck.obj", import.meta.url).href,
   baseColor: new URL("../models/duck/duck_basecolor.png", import.meta.url).href,
   normal: new URL("../models/duck/duck_normal.png", import.meta.url).href,
   metallicRoughness: new URL("../models/duck/duck_metallicroughness.png", import.meta.url).href,
};

// User-provided Meshy GLB; source and original dimensions are recorded in duck.json.
export const duckModelUrl = new URL("./models/entities/duck.glb", import.meta.url).href;

// User-provided textured hen GLB, normalized at runtime to one meter and rigged in code.
export const henModelUrl = new URL("./models/entities/hen.glb", import.meta.url).href;

// User-provided textured rooster GLB, normalized at runtime to one meter and rigged in code like the hen.
export const roosterModelUrl = new URL("./models/entities/rooster.glb", import.meta.url).href;

// User-provided textured and animated farmer GLB.
export const farmerModelUrl = new URL("./models/entities/farmer.glb", import.meta.url).href;

// User-provided grass tile textures. Each quality lists its top and side variants; variant slots currently reuse the same image.
const grassUrls = {
   low: {
      top: new URL("./textures/grass/grass-top-low-1.jpg", import.meta.url).href,
      side: new URL("./textures/grass/grass-side-low-1.jpg", import.meta.url).href,
   },
   full: {
      top: new URL("./textures/grass/grass-top-full-1.png", import.meta.url).href,
      side: new URL("./textures/grass/grass-side-full-1.png", import.meta.url).href,
   },
};
export const grassTileTextures = {
   low: { top: [grassUrls.low.top, grassUrls.low.top, grassUrls.low.top], side: [grassUrls.low.side, grassUrls.low.side, grassUrls.low.side] },
   full: { top: [grassUrls.full.top, grassUrls.full.top, grassUrls.full.top], side: [grassUrls.full.side, grassUrls.full.side, grassUrls.full.side] },
};