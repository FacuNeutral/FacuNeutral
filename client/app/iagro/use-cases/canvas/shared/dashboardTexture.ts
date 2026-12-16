import { SRGBColorSpace, TextureLoader, type Texture } from "three";
import { dashboardScreens } from "../assets/manifest";

type Screen = keyof typeof dashboardScreens;
export type TabletScreen = Exclude<Screen, "phone">;

const textures = new Map<Screen, Texture>();

/** Share each screenshot across devices and load it only on first use. */
export function dashboardTexture(screen: Screen) {
   const cached = textures.get(screen);
   if (cached) return cached;
   const texture = new TextureLoader().load(dashboardScreens[screen], undefined, undefined, error => {
      textures.delete(screen);
      console.error("Failed to load dashboard screenshot", screen, error);
   });
   texture.colorSpace = SRGBColorSpace;
   textures.set(screen, texture);
   return texture;
}

