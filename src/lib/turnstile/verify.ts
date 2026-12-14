import { isTurnstileDummyKey } from "@/lib/turnstile/staging-keys";

export async function turnstileOk(input: {
  token: string | null;
  secret: string | undefined;
  environment: string;
  remoteIp?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  const { token, secret, environment } = input;
  if (environment === "production" && secret && isTurnstileDummyKey(secret)) return false;
  if (environment !== "local") {
    if (!secret || !token) return false;
  } else if (!secret) {
    return token === "local-turnstile-ok";
  }
  if (!secret || !token) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (input.remoteIp) body.set("remoteip", input.remoteIp);
  const response = await (input.fetchImpl ?? fetch)("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) return false;
  const json = (await response.json()) as { success?: boolean };
  return json.success === true;
}
