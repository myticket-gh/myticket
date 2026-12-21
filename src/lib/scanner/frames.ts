export const GATE_FRAME_IDS = [
  "s12",
  "s13a",
  "s13b",
  "s13c",
  "sc0",
  "sc1",
  "sc2",
  "sc3",
  "sc4",
  "sc5",
  "sc6",
  "sc8",
] as const;

export type GateFrameId = (typeof GATE_FRAME_IDS)[number];

export function isGateFrame(state: string): state is GateFrameId {
  return (GATE_FRAME_IDS as readonly string[]).includes(state);
}
