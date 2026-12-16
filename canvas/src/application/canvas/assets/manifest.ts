// Poultry Track dashboard screenshots (project assets). Desktop 960×606, phone 360×684, tablet 840×556.
export const dashboardScreens = {
   system: new URL("./textures/dashboard-system.webp", import.meta.url).href,
   phone: new URL("./textures/dashboard-phone.webp", import.meta.url).href,
   storm: new URL("./textures/dashboard-storm.webp", import.meta.url).href,
   supplies: new URL("./textures/dashboard-supplies.webp", import.meta.url).href,
   entities: new URL("./textures/dashboard-entities.webp", import.meta.url).href,
   "air-quality": new URL("./textures/dashboard-air-quality.webp", import.meta.url).href,
};

// Source: user-provided terrain material sheets, nuevos estilo de terreno/texturas terreno.
// 1254 Ã— 1254 px. Project reference assets; no third-party license asserted.
export const meadowTextures = {
   grass: new URL("./textures/meadow-grass.png", import.meta.url).href,
   path: new URL("./textures/meadow-path.png", import.meta.url).href,
   water: new URL("./textures/meadow-water.png", import.meta.url).href,
};

// User-provided galvanized metal base-color texture, 1254 x 1254 px.
export const supplyMetalTextureUrl = new URL("./textures/metal/exec-beea8936-70d6-4678-ad41-30b0d6869e22.png", import.meta.url).href;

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

/** Start filling the shared loader cache while the introduction is visible. */
export async function preloadStoryScene() {
   const { useGLTF } = await import("@react-three/drei");
   [farmerModelUrl, henModelUrl, roosterModelUrl, duckModelUrl]
      .forEach(url => useGLTF.preload(url));
}

// User-provided skinned tree GLB; provenance and dimensions in environmental/tree.json.
export const treeModelUrl = new URL("./models/environmental/tree.glb", import.meta.url).href;

// User-provided sensor GLBs remain in models/sensors/ as source references.
// Runtime sensors are procedural (objects/primary/sensor/sensorModel.ts); no GLB is loaded.

// User-provided environmental models.
export const environmentalModelUrls = {
   "bags-chest": new URL("./models/environmental/bags-chest.glb", import.meta.url).href,
   "chicken-cage": new URL("./models/environmental/chicken-cage.fbx", import.meta.url).href,
   fan: new URL("./models/environmental/fan.fbx", import.meta.url).href,
   "feathers-bag": new URL("./models/environmental/feathers-bag.glb", import.meta.url).href,
   rack: new URL("./models/environmental/rack.glb", import.meta.url).href,
   "straw-stack": new URL("./models/environmental/straw-stack.fbx", import.meta.url).href,
   "tools-01": new URL("./models/environmental/tools-01.glb", import.meta.url).href,
   "tools-02": new URL("./models/environmental/tools-02.fbx", import.meta.url).href,
};

// User-authored Tripo GLBs with embedded PBR textures; no third-party license asserted.
// Original dimensions (meters): stone 0.9071 x 0.6807 x 0.9746; mossy stone 0.8230 x 0.7435 x 0.9775.
export const rockModelUrls = {
   plain: new URL("./models/entities/stone.glb", import.meta.url).href,
   moss: new URL("./models/entities/mossy-stone.glb", import.meta.url).href,
};

// User-provided Meshy base-color atlas, 4096 x 4096 px; UV layout kept intact.
// Source: discord-reset/tools/meshy-converter/textures/tree/Tree_BaseColor.jpg.
// Selective foliage brightness is applied by the tree material at runtime.
export const treeAuxiliaryTextureUrl = new URL("./textures/tree/tree-base-color-auxiliary.jpg", import.meta.url).href;

// AI-generated painted grass based on user references; no third-party license asserted.
// Full tops: 1254 x 1254; sides: 2048 x 768. Low tops: 512 x 512; sides: 512 x 192.
// Golden olive and moss green variants have matching side images.
const grassUrls = {
   low: {
      top: new URL("./textures/grass/grass-top-low-1.jpg", import.meta.url).href,
      topVariant: new URL("./textures/grass/grass-02-low.jpg", import.meta.url).href,
      side: new URL("./textures/grass/grass-side-low-1.jpg", import.meta.url).href,
      sideVariant: new URL("./textures/grass/grass-side-low-2.jpg", import.meta.url).href,
   },
   full: {
      top: new URL("./textures/grass/grass-top-full-1.png", import.meta.url).href,
      topVariant: new URL("./textures/grass/grass-02.png", import.meta.url).href,
      side: new URL("./textures/grass/grass-side-full-1.png", import.meta.url).href,
      sideVariant: new URL("./textures/grass/grass-side-full-2.png", import.meta.url).href,
   },
};
export const grassTileTextures = {
   low: { top: [grassUrls.low.top, grassUrls.low.topVariant], side: [grassUrls.low.side, grassUrls.low.sideVariant] },
   full: { top: [grassUrls.full.top, grassUrls.full.topVariant], side: [grassUrls.full.side, grassUrls.full.sideVariant] },
};
// User-provided terrain textures; full PNGs and low-resolution JPEGs.
export const dirtTileTextures = {
   low: { top: [new URL("./textures/dirt/01_dirt-low.jpg", import.meta.url).href, new URL("./textures/dirt/02_dirt_variant-low.jpg", import.meta.url).href], side: new URL("./textures/dirt/dirt_side-low.jpg", import.meta.url).href },
   full: { top: [new URL("./textures/dirt/01_dirt.png", import.meta.url).href, new URL("./textures/dirt/02_dirt_variant.png", import.meta.url).href], side: new URL("./textures/dirt/dirt_side.png", import.meta.url).href },
};

// User-provided terrain textures; full PNGs and low-resolution JPEGs.
export const stoneTileTextures = {
   low: { top: [new URL("./textures/stone/01_stone-low.jpg", import.meta.url).href, new URL("./textures/stone/02_stone_variant-low.jpg", import.meta.url).href], corner: new URL("./textures/stone/03_stone_grass_corner-low.jpg", import.meta.url).href, edge: new URL("./textures/stone/04_stone_grass_side_edge-low.jpg", import.meta.url).href },
   full: { top: [new URL("./textures/stone/01_stone.png", import.meta.url).href, new URL("./textures/stone/02_stone_variant.png", import.meta.url).href], corner: new URL("./textures/stone/03_stone_grass_corner.png", import.meta.url).href, edge: new URL("./textures/stone/04_stone_grass_side_edge.png", import.meta.url).href },
};

// User-provided straw bedding textures, 1254 x 1254 px; the second variant includes feathers.
export const strawTileTextures = {
   low: [
      new URL("./textures/straw/straw-01-low.jpg", import.meta.url).href,
      new URL("./textures/straw/straw-02-low.jpg", import.meta.url).href,
   ],
   full: [
      new URL("./textures/straw/straw-01.png", import.meta.url).href,
      new URL("./textures/straw/straw-02.png", import.meta.url).href,
   ],
};

// Companion tangent-space normal maps for the same straw/feather UVs; linear data.
export const strawTileNormalTextures = {
   low: [
      new URL("./textures/straw/straw-01-normal-low.jpg", import.meta.url).href,
      new URL("./textures/straw/straw-02-normal-low.jpg", import.meta.url).href,
   ],
   full: [
      new URL("./textures/straw/straw-01-normal.png", import.meta.url).href,
      new URL("./textures/straw/straw-02-normal.png", import.meta.url).href,
   ],
};
// User-provided Blynk logo, 300 x 300 px.
export const blynkLogoUrl = new URL("./blynk-logo.svg", import.meta.url).href;

