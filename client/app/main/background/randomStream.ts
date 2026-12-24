export function randomStream(seed: number) {
   return () => {
      seed = Math.imul(seed, 1664525) + 1013904223;
      return (seed >>> 0) / 4294967296;
   };
}
