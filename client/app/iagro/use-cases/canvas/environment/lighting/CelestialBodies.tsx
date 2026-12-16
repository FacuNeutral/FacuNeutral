import { Billboard } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CircleGeometry, Group, Vector3, type OrthographicCamera } from "three";

function MoonCrater({ x, y, radius, opacity }: { x: number; y: number; radius: number; opacity: number }) {
  const patches = useMemo(() => [1, .78].map((scale, index) => {
    const geometry = new CircleGeometry(radius * scale, 24);
    const positions = geometry.getAttribute("position");
    for (let vertex = 0; vertex < positions.count; vertex++) {
      const px = x + positions.getX(vertex) + index * .025;
      const py = y + positions.getY(vertex) - index * .025;
      positions.setXYZ(vertex, px, py, Math.sqrt(Math.max(0, 1 - px * px - py * py)) + .018 + index * .008);
    }
    geometry.computeVertexNormals();
    return geometry;
  }), [x, y, radius]);
  useEffect(() => () => patches.forEach(geometry => geometry.dispose()), [patches]);
  return <>{patches.map((geometry, index) => <mesh key={index} geometry={geometry} raycast={() => null}>
    <meshBasicMaterial color={index ? "#cad0e2" : "#aab4d1"} transparent={opacity < 1} opacity={opacity} depthWrite={opacity === 1} toneMapped={false} />
  </mesh>)}</>;
}

/** Decorative, unlit sky sculptures; these do not change the scene's actual lighting. */
export function CelestialBody({ kind, opacity = .8 }: { kind: "sun" | "moon"; opacity?: number }) {
  const moon = kind === "moon";
  return <Billboard><group name={`sky-${kind}`} scale={0.5}>
    <mesh position={[0, 0, -.2]} raycast={() => null}>
      <circleGeometry args={[1.65, 48]} />
      <meshBasicMaterial color={moon ? "#c7d5ff" : "#ffd573"} transparent opacity={.08 * opacity} depthWrite={false} toneMapped={false} />
    </mesh>
    <mesh raycast={() => null}>
      <icosahedronGeometry args={[1, 3]} />
      <meshStandardMaterial color={moon ? "#e5e5f1" : "#ffd16b"} emissive={moon ? "#9aabd0" : "#ffad3d"} emissiveIntensity={moon ? .65 : 1.3} roughness={1} flatShading transparent={opacity < 1} opacity={opacity} depthWrite={opacity === 1} toneMapped={false} />
    </mesh>
    {moon ? [[-.32, .35, .2], [.3, -.2, .25], [-.38, -.35, .12], [.28, .52, .1]].map(([x, y, radius], index) => <MoonCrater key={index} x={x} y={y} radius={radius} opacity={opacity} />) : Array.from({ length: 12 }, (_, index) => {
      const angle = index / 12 * Math.PI * 2;
      return <mesh key={index} position={[Math.cos(angle) * 1.3, Math.sin(angle) * 1.3, 0]} rotation={[0, 0, angle - Math.PI / 2]} raycast={() => null}>
        <coneGeometry args={[.055, .22, 3]} /><meshBasicMaterial color="#ffe5a2" transparent={opacity < 1} opacity={opacity} depthWrite={opacity === 1} toneMapped={false} />
      </mesh>;
    })}
  </group></Billboard>;
}

/** Opposite points on one orbit: only the body above the horizon is shown. */
export default function CelestialBodies({ hour, extent, center, bounds, opacity = .8 }: { hour: number; extent: number; center: [number, number]; bounds: [number, number, number, number]; opacity?: number }) {
  const sun = useRef<Group>(null), moon = useRef<Group>(null);
  const axes = useRef({ right: new Vector3(), point: new Vector3(), corners: Array.from({ length: 4 }, () => new Vector3()) });
  const scale = Math.max(.7, extent * .055);
  useFrame(({ camera }) => {
    const { right: rightAxis, point, corners } = axes.current;
    rightAxis.setFromMatrixColumn(camera.matrixWorld, 0);
    const [minX, maxX, minZ, maxZ] = bounds;
    // Follow the projected back edge, including roof clearance, in any viewport aspect.
    [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]].forEach(([x, z], index) => corners[index].set(x, 3.5, z).project(camera));
    const ortho = camera as OrthographicCamera;
    const visibleHeight = (ortho.top - ortho.bottom) / ortho.zoom;
    // Stay behind the farm while keeping the sculpture inside the camera's far clip.
    const depth = .95;
    const angle = (hour - 6) / 24 * Math.PI * 2;
    const radius = extent * .42;
    for (const [body, phase] of [[sun.current, angle], [moon.current, angle + Math.PI]] as const) {
      if (!body) continue;
      const height = Math.sin(phase);
      body.visible = height > 0 && opacity > 0;
      const across = Math.cos(phase) * radius;
      const x = point.set(center[0], 0, center[1]).addScaledVector(rightAxis, across).project(camera).x;
      let edge = -Infinity;
      for (let index = 0; index < 4; index++) {
        const a = corners[index], b = corners[(index + 1) % 4];
        if (Math.abs(b.x - a.x) < 1e-6 || x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) continue;
        edge = Math.max(edge, a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x));
      }
      if (!Number.isFinite(edge)) edge = Math.max(...corners.map(corner => corner.y));
      const clearance = (scale * 1.6 + extent * (.012 + height * .018)) * 2 / visibleHeight;
      body.position.copy(point.set(x, edge + clearance, depth).unproject(camera));
    }
  });
  return <group name="celestial-orbit">
    <group ref={sun} scale={scale}><CelestialBody kind="sun" opacity={opacity} /></group>
    <group ref={moon} scale={scale}><CelestialBody kind="moon" opacity={opacity} /></group>
  </group>;
}
