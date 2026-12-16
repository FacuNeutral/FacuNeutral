import type { ComponentProps } from "react";
import { useCanvasDebug, debugObjectEnabled } from "../../../development/debug/debugOptions";
import { useEffect, useMemo } from "react";
import { BoxGeometry, ConeGeometry, MeshStandardMaterial } from "three";
import { PrimaryBuilder } from "../primaryGeometry";
import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import type { EnvironmentModel, EnvironmentPlacement } from "../../../shared/environmentModel";

const builder = new PrimaryBuilder();
const iron = "#34323a";
builder.box("post-socket", [0.13, 0.1, 0.13], [0, 0.05, 0], iron);
builder.box("neck", [0.055, 0.18, 0.055], [0, 0.16, 0], iron);
builder.box("base", [0.29, 0.045, 0.29], [0, 0.255, 0], iron);
for (const x of [-0.115, 0.115]) for (const z of [-0.115, 0.115])
   builder.box(`frame-${x}-${z}`, [0.023, 0.30, 0.023], [x, 0.42, z], iron);
builder.box("eave", [0.34, 0.035, 0.34], [0, 0.585, 0], iron);
const roof = new ConeGeometry(0.255, 0.18, 4);
roof.rotateY(Math.PI / 4); roof.translate(0, 0.685, 0);
builder.add("roof", roof, "#48424a", 0.025);
builder.box("finial", [0.04, 0.09, 0.04], [0, 0.80, 0], iron);
const frame = builder.finish("path-lantern-frame", "Procedural lantern inspired by the user's farm render");
frame.material.roughness = 0.65; frame.material.metalness = 0.35;
const glassGeometry = new BoxGeometry(0.22, 0.28, 0.22);
glassGeometry.translate(0, 0.42, 0);
const glass: EnvironmentModel = { name: "path-lantern-amber-glass", geometry: glassGeometry,
   source: "Procedural amber glass",
   material: new MeshStandardMaterial({ color: "#ffcc77", emissive: "#ff9d35", emissiveIntensity: 0.8,
      roughness: 0.35, transparent: true, opacity: 0.64, depthWrite: false }) };
const coreGeometry = new BoxGeometry(0.065, 0.19, 0.065);
coreGeometry.translate(0, 0.39, 0);
const core: EnvironmentModel = { name: "path-lantern-core", geometry: coreGeometry,
   source: "Procedural lantern flame",
   material: new MeshStandardMaterial({ color: "#ffe8a8", emissive: "#ffce75", emissiveIntensity: 2.8, toneMapped: false }) };

/** Ground pivot is the top of an existing fence post, not the path surface. */
function PathLanternContent({ placements, intensity = 1 }: { placements: EnvironmentPlacement[]; intensity?: number }) {
   const [litGlass, litCore] = useMemo(() => [glass, core].map(model => {
      const material = model.material.clone();
      material.emissiveIntensity *= intensity;
      if (intensity === 0) material.color.set("#645b49");
      return { ...model, material };
   }), [intensity]);
   useEffect(() => () => {
      litGlass.material.dispose();
      litCore.material.dispose();
   }, [litGlass, litCore]);
   return <group name="path-lanterns">
      <EnvironmentInstances model={frame} placements={placements} />
      <EnvironmentInstances model={litGlass} placements={placements} castShadow={false} />
      <EnvironmentInstances model={litCore} placements={placements} castShadow={false} />
   </group>;
}

export default function PathLantern(props: ComponentProps<typeof PathLanternContent>) {
   const debug = useCanvasDebug();
   return (!debug || debugObjectEnabled(debug, "path-lantern")) ? <PathLanternContent {...props} /> : null;
}
