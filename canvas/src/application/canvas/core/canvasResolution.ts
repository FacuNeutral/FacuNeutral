import { Vector2, type WebGLRenderer } from "three";

export const MAX_CANVAS_WIDTH = 1920;

/** The saved DPR is a ceiling, including on high-density screens and browser zoom. */
export function canvasResolution(width: number, requestedDpr: number) {
   const containerWidth = Math.min(Math.max(0, width), MAX_CANVAS_WIDTH);
   return {
      containerWidth,
      dpr: containerWidth > 0 ? Math.min(requestedDpr, MAX_CANVAS_WIDTH / containerWidth) : requestedDpr,
      adjusting: width > MAX_CANVAS_WIDTH || containerWidth * requestedDpr > MAX_CANVAS_WIDTH,
   };
}

/** Clamp before Three allocates buffers, including intermediate resize operations. */
export function limitCanvasRenderer<T extends Pick<WebGLRenderer, "getSize" | "getPixelRatio" | "setSize" | "setPixelRatio" | "setDrawingBufferSize">>(renderer: T): T {
   const setSize = renderer.setSize.bind(renderer);
   const setPixelRatio = renderer.setPixelRatio.bind(renderer);
   const setDrawingBufferSize = renderer.setDrawingBufferSize.bind(renderer);
   const size = new Vector2();
   let requestedDpr = renderer.getPixelRatio();
   let applyingRatio = false;
   const cappedDpr = (width: number) => Math.min(requestedDpr, MAX_CANVAS_WIDTH / Math.max(1, width));
   const applyRatio = (dpr: number) => {
      applyingRatio = true;
      try { setPixelRatio(dpr); }
      finally { applyingRatio = false; }
   };
   renderer.setSize = (width, height, updateStyle = true) => {
      if (applyingRatio) { setSize(width, height, updateStyle); return; }
      const dpr = cappedDpr(width);
      // Lower density before growing; shrink dimensions before raising density.
      // Three's setPixelRatio itself reallocates at the previous logical size.
      if (dpr < renderer.getPixelRatio()) applyRatio(dpr);
      setSize(width, height, updateStyle);
      if (dpr > renderer.getPixelRatio()) applyRatio(dpr);
   };
   renderer.setPixelRatio = value => {
      if (!Number.isFinite(value) || value <= 0) return;
      requestedDpr = value;
      renderer.getSize(size);
      renderer.setSize(size.x, size.y, false);
   };
   renderer.setDrawingBufferSize = (width, height, pixelRatio) => {
      requestedDpr = Number.isFinite(pixelRatio) && pixelRatio > 0 ? pixelRatio : 1;
      setDrawingBufferSize(width, height, cappedDpr(width));
   };
   renderer.getSize(size);
   renderer.setSize(size.x, size.y, false);
   return renderer;
}
