/** Keep the door screen awake while the browser allows it. A missing API is ignored. */
export async function holdScreenAwake(): Promise<void> {
  try {
    const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<unknown> } }).wakeLock;
    await wakeLock?.request("screen");
  } catch {
    /* The verdict text still works if the phone sleeps. */
  }
}
