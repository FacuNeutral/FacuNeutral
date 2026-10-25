import { Instance, Instances } from "@react-three/drei";
import type { EnvironmentModel, EnvironmentPlacement } from "./environmentModel";

export default function EnvironmentInstances({ model, placements, castShadow = true, receiveShadow = true }: {
   model: EnvironmentModel; placements: EnvironmentPlacement[]; castShadow?: boolean; receiveShadow?: boolean;
}) {
   if (!placements.length) return null;
   return (
      <Instances key={placements.length} name={`${model.name}-instances`} geometry={model.geometry} material={model.material}
         limit={placements.length} range={placements.length} castShadow={castShadow} receiveShadow={receiveShadow} dispose={null}
         userData={{ placementIds: placements.map(({ id }) => id) }}>
         {placements.map(({ id, position = [0, 0, 0], rotationY = 0, scale = 1, spanScale = 1, onSelect }, index) => (
            <Instance key={`${id}:${index}`} name={id} position={position} rotation={[0, rotationY, 0]} scale={[scale * spanScale, scale, scale]}
               onClick={onSelect ? (event) => { event.stopPropagation(); onSelect(id); } : undefined} />
         ))}
      </Instances>
   );
}
