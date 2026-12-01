export type TurnstileApi = {
  render: (
    container: unknown,
    options: {
      sitekey: string;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

/** Draws one widget with Cloudflare's explicit API and asks for a fresh token after expiry or error. */
export function bindTurnstile(container: unknown, siteKey: string, api: TurnstileApi) {
  let id = "";
  id = api.render(container, {
    sitekey: siteKey,
    "expired-callback": () => {
      if (id) api.reset(id);
    },
    "error-callback": () => {
      if (id) api.reset(id);
    },
  });
  return {
    id,
    remove() {
      api.remove(id);
    },
  };
}
