import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * Some client-rendered previews intermittently stall during long accessibility
 * sweeps. Reload only the stalled preview, at most once for it and three times
 * per test. The final readiness assertion and every axe check still apply.
 */
export async function expectPreviewReady(
  page: Page,
  ready: Locator,
  label: string,
  status: number,
  state: "visible" | "detached" = "visible",
): Promise<void> {
  try {
    await ready.waitFor({ state, timeout: 5_000 });
    return;
  } catch {
    // The assertions below report a failure if the preview is still not ready.
  }

  const info = test.info();
  const previous = info.annotations.filter((annotation) => annotation.type === "preview-reload").length;
  if (previous < 3) {
    const description = `${label} did not render within 5 seconds; reloaded once`;
    info.annotations.push({ type: "preview-reload", description });
    console.warn(description);
    const reloaded = await page.reload();
    expect(reloaded?.status(), label).toBe(status);
  }

  if (state === "detached") await expect(ready, label).toHaveCount(0);
  else await expect(ready, label).toBeVisible();
}
