import { staticCanvas } from "../../staticCanvas";
import { useEffect, useState } from "react";
import bundled from "../data/portrait-animations.json";
import { portraitDatabaseSchema, type PortraitDatabase } from "../data/portraitAnimations";

export const initialPortraitDatabase = portraitDatabaseSchema.parse(bundled);
export function usePortraitDatabase() {
  const [database, setDatabase] = useState<PortraitDatabase>(initialPortraitDatabase);
  const [ready, setReady] = useState(staticCanvas);
  const [error, setError] = useState("");
  useEffect(() => {
    if (staticCanvas) return;
    let active = true;
    fetch("/api/portrait-animations").then(async r => {
      if (!r.ok) throw new Error("No se pudo cargar el JSON editable.");
      const value = portraitDatabaseSchema.parse(await r.json());
      if (active) { setDatabase(value); setReady(true); }
    }).catch(e => { if (active) setError(String(e.message)); });
    return () => { active = false; };
  }, []);
  return { database, setDatabase, ready, error };
}
