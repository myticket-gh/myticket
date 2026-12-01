import { describe, expect, it, vi } from "vitest";

import { bindTurnstile, type TurnstileApi } from "@/lib/turnstile/widget";

describe("turnstile widget", () => {
  it("renders explicitly and resets after expiry or an error", () => {
    const reset = vi.fn();
    const remove = vi.fn();
    const render = vi.fn<TurnstileApi["render"]>(() => "widget-1");
    const container = {};
    const bound = bindTurnstile(container, "1x00000000000000000000AA", { render, reset, remove });
    expect(render).toHaveBeenCalledWith(container, expect.objectContaining({ sitekey: "1x00000000000000000000AA" }));
    const options = render.mock.calls[0][1];
    options["expired-callback"]?.();
    options["error-callback"]?.();
    expect(reset).toHaveBeenCalledTimes(2);
    expect(reset).toHaveBeenCalledWith("widget-1");
    bound.remove();
    expect(remove).toHaveBeenCalledWith("widget-1");

    const pay = documentLike();
    bindTurnstile(pay, "1x00000000000000000000AA", { render, reset, remove });
    expect(render).toHaveBeenCalledTimes(2);
    expect(render.mock.calls[1][0]).toBe(pay);
  });
});

function documentLike() {
  return { id: "pay-step" };
}
