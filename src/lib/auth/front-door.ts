export const FRONT_DOOR_FRAMES = ["a1", "a2", "a2b", "cx1", "a2l", "fm1", "fm2", "fm3", "fm4", "cx2"] as const;

export type FrontDoorFrameId = (typeof FRONT_DOOR_FRAMES)[number];

export function isFrontDoorFrame(id: string): id is FrontDoorFrameId {
  return (FRONT_DOOR_FRAMES as readonly string[]).includes(id);
}

export const SAMPLE_EMAIL = "ama.mensah@gmail.com";

export function channelForContact(contact: string): "email" | "whatsapp" {
  return contact.includes("@") ? "email" : "whatsapp";
}

export function formatWait(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
