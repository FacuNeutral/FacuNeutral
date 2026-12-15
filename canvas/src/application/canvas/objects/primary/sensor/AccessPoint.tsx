export default function AccessPoint() {
   return <group name="access-point">
      <mesh position={[0, .14, 0]} castShadow>
         <boxGeometry args={[.52, .28, .20]} />
         <meshStandardMaterial color="#fff2d6" roughness={.23} />
      </mesh>
      {[-.19, .19].map(x => <mesh key={x} position={[x, .39, -.055]}>
         <cylinderGeometry args={[.018, .026, .28, 10]} />
         <meshStandardMaterial color="#fff7e1" roughness={.23} />
      </mesh>)}
      <mesh position={[0, .10, .102]}>
         <boxGeometry args={[.13, .025, .006]} />
         <meshStandardMaterial color="#b90807" roughness={.22} metalness={.08} />
      </mesh>
   </group>;
}
