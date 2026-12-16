import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface HouseRoomSettings { inside: boolean; daylight: number; warmth: number; fire: number }
export const DEFAULT_HOUSE_ROOM: HouseRoomSettings = { inside: true, daylight: 1.1, warmth: 1, fire: 1 };

/** Each placement owns its cutaway and lighting without taking over the camera. */
export const useHouseInterior = create(persist<{
   rooms: Record<string, HouseRoomSettings>;
   update: (id: string, patch: Partial<HouseRoomSettings>) => void;
}>((set) => ({
   rooms: {},
   update: (id, patch) => set(state => ({ rooms: { ...state.rooms, [id]: { ...DEFAULT_HOUSE_ROOM, ...state.rooms[id], ...patch } } })),
}), { name: "poultry-track:house-rooms-v2" }));
