export const DATE_CHANGE_FRAME_IDS = ["pp0", "pp1", "pp2", "pp3"] as const;

export type DateChangeFrameId = (typeof DATE_CHANGE_FRAME_IDS)[number];

export function dateChangePreviewId(state: string): DateChangeFrameId | null {
  if ((DATE_CHANGE_FRAME_IDS as readonly string[]).includes(state)) {
    return state as DateChangeFrameId;
  }
  return null;
}
