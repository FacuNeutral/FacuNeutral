import { useState } from "react";
import { DEFAULT_HOUSE_ROOM, useHouseInterior } from "../state/houseInterior";
import type { SceneObject } from "../data/scenarioSchema";
import { animationOptions, resolvedAnimation } from "../shared/editorAnimations";
import { MAX_COVER_LIFT, resolveCoverLifts } from "../objects/primary/crop-cover/CropCover.types";
import TextureTuningControls from "./TextureTuningControls";
import { objectTextureGroup } from "../state/terrainTextureTuning";
import { DEFAULT_FAN_DUST_AMOUNT, DEFAULT_FAN_LIGHT_OPACITY, type FanEffectSettings } from "../environment/effects/FanAtmosphere";
import { SENSOR_LED_OPTIONS, type SensorSettings } from "../objects/primary/sensor/Sensor.types";

export function SensorControls({ sensorLedMode = "data", sensorWindLines = true, station = false, camera = false, cameraMotion = true, cameraScan = true, cameraScanColor = "#ff352b", cameraScanAngle = 42, cameraScanThickness = .008, onChange }: SensorSettings & { station?: boolean; camera?: boolean; onChange: (patch: SensorSettings) => void }) {
   return <section className="space-y-2 text-xs">
      <label className="block">LED de estado
         <select aria-label="LED de estado" className="mt-1 w-full rounded bg-neutral-800 p-2" value={sensorLedMode}
            onChange={event => onChange({ sensorLedMode: event.target.value as SensorSettings["sensorLedMode"] })}>
            {SENSOR_LED_OPTIONS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
         </select>
      </label>
      {station && <label className="flex items-center gap-2"><input type="checkbox" checked={sensorWindLines}
         onChange={event => onChange({ sensorWindLines: event.target.checked })} />Líneas de viento</label>}
      {camera && <>
         <label className="flex items-center gap-2"><input type="checkbox" checked={cameraMotion} onChange={event => onChange({ cameraMotion: event.target.checked })} />Movimiento de cámara</label>
         <label className="flex items-center gap-2"><input type="checkbox" checked={cameraScan} onChange={event => onChange({ cameraScan: event.target.checked })} />Escáner láser</label>
         <label className="block">Color del escáner<input aria-label="Color del escáner" className="ml-2" type="color" value={cameraScanColor} onChange={event => onChange({ cameraScanColor: event.target.value })} /></label>
         <label className="block">Apertura del escáner: {cameraScanAngle}°<input aria-label="Apertura del escáner" className="block w-full" type="range" min="10" max="90" step="1" value={cameraScanAngle} onChange={event => onChange({ cameraScanAngle: +event.target.value })} /></label>
         <label className="block">Grosor del láser: {(cameraScanThickness * 1000).toFixed(0)} mm<input aria-label="Grosor del láser" className="block w-full" type="range" min="0.002" max="0.03" step="0.001" value={cameraScanThickness} onChange={event => onChange({ cameraScanThickness: +event.target.value })} /></label>
         <p className="text-neutral-400">Seis rayos de hasta 1,25 m parpadean rápidamente mientras giran formando un cono. La apertura y el grosor se aplican a todas las cámaras.</p>
      </>}
      <p className="text-neutral-400">Recepción de datos: destellos breves en grupos, con pausas entre transmisiones.</p>
   </section>;
}

export function HouseInteriorControls({ roomId }: { roomId: string }) {
   const settings = useHouseInterior(state => state.rooms[roomId] ?? DEFAULT_HOUSE_ROOM);
   const update = useHouseInterior(state => state.update);
   return <section className="space-y-3 text-xs">
      <h4>Iluminación del interior</h4>
      {([{ key: "warmth", label: "Luz cálida" }, { key: "fire", label: "Fuego" }] as const).map(({ key, label }) => <label key={key} className="block">
         {label}: {settings[key].toFixed(2)}×
         <input aria-label={label} className="block w-full accent-primary" type="range" min="0" max="2" step="0.05"
            value={settings[key]} onChange={event => update(roomId, { [key]: Number(event.target.value) })} />
      </label>)}
   </section>;
}

export function FanEffectControls({ fanLightOpacity = DEFAULT_FAN_LIGHT_OPACITY, fanDustAmount = DEFAULT_FAN_DUST_AMOUNT, onChange }: FanEffectSettings & { onChange: (patch: FanEffectSettings) => void }) {
   return <div className="space-y-2 text-xs">
      <label className="block">Transparencia de la luz: {Math.round((1 - fanLightOpacity) * 100)}%
         <input aria-label="Transparencia de la luz" className="block w-full accent-amber-400" type="range" min="0" max="1" step="0.01"
            value={1 - fanLightOpacity} onChange={(event) => onChange({ fanLightOpacity: 1 - Number(event.target.value) })} />
      </label>
      <label className="block">Cantidad de polvo: {Math.round(fanDustAmount * 100)}%
         <input aria-label="Cantidad de polvo" className="block w-full accent-amber-400" type="range" min="0" max="1" step="0.01"
            value={fanDustAmount} onChange={(event) => onChange({ fanDustAmount: Number(event.target.value) })} />
      </label>
   </div>;
}

export function CoverLiftControls({ variant, rollerLift, edgeLift, onChange }: {
   variant?: string; rollerLift?: number; edgeLift?: number; onChange: (patch: { rollerLift?: number; edgeLift?: number }) => void;
}) {
   const { lift, edge } = resolveCoverLifts(variant === "garden" ? "garden" : "bed", rollerLift, edgeLift);
   return <div className="space-y-3">
      <label className="editor-slider-label">Altura del rollo: {lift.toFixed(2)} m
         <input aria-label="Altura del rollo" type="range" min="0" max={MAX_COVER_LIFT} step="0.01" value={lift} onChange={(e) => onChange({ rollerLift: +e.target.value, edgeLift: edge })} />
      </label>
      <label className="editor-slider-label">Altura del borde libre: {edge.toFixed(2)} m
         <input aria-label="Altura del borde libre" type="range" min="0" max={MAX_COVER_LIFT} step="0.01" value={edge} onChange={(e) => onChange({ rollerLift: lift, edgeLift: +e.target.value })} />
      </label>
   </div>;
}

export function EditorSizeControls({ object, sizeBase = 1, onChange, onBaseChange }: {
   object: SceneObject; sizeBase?: number; onChange: (size: number) => void; onBaseChange?: (size: number) => boolean;
}) {
   const [editedBase, setEditedBase] = useState<{ type: string; source: number; value: string } | null>(null);
   const baseInput = editedBase?.type === object.object && editedBase.source === sizeBase ? editedBase.value : String(sizeBase);
   const base = Number(baseInput);
   return <div className="space-y-3">
      <label className="editor-slider-label">Tamaño: {(object.size / sizeBase).toFixed(2)}×
         <input aria-label="Escalar objeto" type="range" min={0.25 / sizeBase} max={3 / sizeBase} step={0.05 / sizeBase} value={object.size / sizeBase} onChange={(event) => onChange(Math.round(+event.target.value * sizeBase * 1000000) / 1000000)} />
      </label>
      {onBaseChange && <>
         <label className="editor-slider-label">Tamaño global de ×1
            <input aria-label="Tamaño global de ×1" type="number" min="0.25" max="3" step="0.05" value={baseInput} onChange={(event) => setEditedBase({ type: object.object, source: sizeBase, value: event.target.value })} />
         </label>
         <button type="button" className="editor-button" disabled={!baseInput || !Number.isFinite(base) || base < 0.25 || base > 3 || base === sizeBase} onClick={() => onBaseChange(base)}>Actualizar ×1</button>
         <p className="editor-menu-note">Cambia la base de este tipo en el escenario, conserva los multiplicadores y se usa para los objetos nuevos.</p>
      </>}
   </div>;
}

export default function EditorObjectControls({ object, onChange, sizeBase = 1, onBaseChange }: {
   object: SceneObject; onChange: (patch: Partial<SceneObject>) => void; sizeBase?: number; onBaseChange?: (size: number) => boolean;
}) {
   const options = animationOptions(object.object, object.variant);
   return <div className="space-y-3">
      {object.object === "house" && <HouseInteriorControls roomId={object.id} />}
      {(object.object === "sensor-01" || object.object === "sensor-02" || object.object === "sensor-camera") && <SensorControls {...object} camera={object.object === "sensor-camera"} station={object.object === "sensor-02"} onChange={onChange} />}
      {object.object === "sensor-camera" && object.id !== "defaults" && <section className="space-y-2">
         <label className="editor-slider-label">Altura de la cámara (m)
            <input aria-label="Altura de la cámara" type="number" min="-10" max="30" step="0.05" value={+object.position[1].toFixed(3)}
               onChange={event => { if (event.target.value !== "" && Number.isFinite(event.target.valueAsNumber)) onChange({ position: [object.position[0], Math.max(-10, Math.min(30, event.target.valueAsNumber)), object.position[2]] }); }} />
         </label>
         <div className="flex gap-2">{([-1, 1] as const).map(direction => <button type="button" key={direction} className="editor-button" aria-label={direction < 0 ? "Bajar cámara" : "Subir cámara"}
            onClick={() => onChange({ position: [object.position[0], Math.max(-10, Math.min(30, Math.round((object.position[1] + direction * .05) * 100) / 100)), object.position[2]] })}>
            {direction < 0 ? "↓ Bajar" : "↑ Subir"} 5 cm
         </button>)}</div>
      </section>}
      <EditorSizeControls object={object} sizeBase={sizeBase} onChange={(size) => onChange({ size })} onBaseChange={onBaseChange} />
      {object.object === "path-lantern" && <label className="editor-slider-label">Intensidad de esta farola: {(object.lightIntensity ?? 1).toFixed(2)}×
         <input aria-label="Intensidad de esta farola" type="range" min="0" max="4" step="0.05" value={object.lightIntensity ?? 1} onChange={event => onChange({ lightIntensity: +event.target.value })} />
      </label>}
      <TextureTuningControls group={objectTextureGroup(object.object, object.variant)} className="w-full cursor-pointer" labelClassName="editor-slider-label" />
      <p className="editor-menu-note">{object.object === "rock" ? "El tono y el brillo se aplican solo a las rocas de esta variante." : "El tono y el brillo se aplican a todos los objetos de este tipo."}</p>
      {!!options.length && <label className="block text-sm">{object.object === "fan" || object.variant === "wall-fan" ? "Velocidad del ventilador" : "Animación inicial"}<select className="mt-1 w-full rounded bg-neutral-800 p-2" value={resolvedAnimation(object)} onChange={(e) => onChange({ animation: e.target.value as SceneObject["animation"] })}>
         {options.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
      </select></label>}
      {(object.object === "fan" || object.variant === "wall-fan") && <FanEffectControls fanLightOpacity={object.fanLightOpacity} fanDustAmount={object.fanDustAmount} onChange={onChange} />}
      {object.animation === "strong-wind" && <label className="block text-sm">Intensidad del viento<input className="w-full" type="range" min="1" max="4" step="0.1" value={object.windIntensity ?? 4} onChange={(e) => onChange({ windIntensity: +e.target.value })} /></label>}
      {(object.object === "duck" || object.object === "farmer") && <div className="space-y-3">
         <label className="editor-slider-label">Brillo (rugosidad): {object.surface?.roughness === undefined ? "original" : object.surface.roughness.toFixed(2)}
            <input aria-label="Rugosidad" type="range" min="0" max="5" step="0.05" value={object.surface?.roughness ?? 0.7} onChange={(e) => onChange({ surface: { ...object.surface, roughness: +e.target.value } })} />
         </label>
         <label className="editor-slider-label">Reflejo: {object.surface?.reflection === undefined ? "original" : object.surface.reflection.toFixed(2)}
            <input aria-label="Reflejo" type="range" min="0" max="6" step="0.1" value={object.surface?.reflection ?? 1} onChange={(e) => onChange({ surface: { ...object.surface, reflection: +e.target.value } })} />
         </label>
         {object.surface && <button type="button" className="editor-button" onClick={() => onChange({ surface: undefined })}>Restablecer acabado</button>}
      </div>}
      {object.object === "crop-cover" && <CoverLiftControls variant={object.variant} rollerLift={object.rollerLift} edgeLift={object.edgeLift} onChange={onChange} />}
   </div>;
}
