import { describe, expect, it, vi } from "vitest";

import {
  isCfAccessEnforced,
  readCfAccessConfigFromEnv,
  verifyCloudflareAccessJwt,
} from "@/lib/cloudflare-access/verify-access-jwt";

describe("Cloudflare Access JWT gate", () => {
  it("skips enforcement when env vars are unset", () => {
    expect(isCfAccessEnforced(undefined, undefined)).toBe(false);
    expect(isCfAccessEnforced("team.cloudflareaccess.com", "")).toBe(false);
  });

  it("reads config when both env vars are set", () => {
    const prevTeam = process.env.CF_ACCESS_TEAM_DOMAIN;
    const prevAud = process.env.CF_ACCESS_AUD;
    process.env.CF_ACCESS_TEAM_DOMAIN = "myteam.cloudflareaccess.com";
    process.env.CF_ACCESS_AUD = "aud-123";
    expect(readCfAccessConfigFromEnv()).toEqual({
      teamDomain: "myteam.cloudflareaccess.com",
      audience: "aud-123",
    });
    process.env.CF_ACCESS_TEAM_DOMAIN = prevTeam;
    process.env.CF_ACCESS_AUD = prevAud;
  });

  it("accepts valid JWT via jose", async () => {
    const verify = vi.fn().mockResolvedValue({ payload: { email: "a@b.com" } });
    const getJwks = vi.fn().mockReturnValue({});
    const ok = await verifyCloudflareAccessJwt(
      "token",
      { teamDomain: "myteam.cloudflareaccess.com", audience: "aud" },
      verify,
      getJwks,
    );
    expect(ok).toBe(true);
    expect(verify).toHaveBeenCalled();
  });

  it("rejects when jwtVerify throws", async () => {
    const verify = vi.fn().mockRejectedValue(new Error("bad jwt"));
    const getJwks = vi.fn().mockReturnValue({});
    const ok = await verifyCloudflareAccessJwt(
      "token",
      { teamDomain: "myteam.cloudflareaccess.com", audience: "aud" },
      verify,
      getJwks,
    );
    expect(ok).toBe(false);
  });
});