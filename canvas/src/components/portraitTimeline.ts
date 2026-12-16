export interface PortraitFrame {
  src: string;
  durationMs: number;
}

export interface PortraitClip {
  frames: readonly PortraitFrame[];
  /** Number of occurrences before proceeding to the next clip. */
  repeat?: number;
  /** Hold the base before each occurrence; omit for continuous playback. */
  pauseMs?: number;
}

export interface PortraitResource {
  base: string;
  clips: readonly PortraitClip[];
}

/** A cycle starts with its pause, so every loop boundary also rests on the base. */
export function createPortraitTimeline(resource: PortraitResource): PortraitFrame[] {
  return resource.clips.flatMap(clip => {
    const repeat = clip.repeat ?? 1;
    const pause = clip.pauseMs ?? 0;
    if (!Number.isSafeInteger(repeat) || repeat < 1 || !Number.isFinite(pause) || pause < 0) return [];
    return Array.from({ length: repeat }, () => [
      ...(pause > 0 ? [{ src: resource.base, durationMs: pause }] : []),
      ...clip.frames,
    ]).flat();
  });
}
