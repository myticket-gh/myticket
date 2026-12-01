import { createRemoteJWKSet, jwtVerify, type JWTVerifyOptions } from "jose";

export type CfAccessConfig = {
  teamDomain: string;
  audience: string;
};

export function isCfAccessEnforced(
  teamDomain: string | undefined,
  audience: string | undefined,
): teamDomain is string {
  const domain = teamDomain?.trim();
  const aud = audience?.trim();
  return Boolean(domain && aud);
}

export function readCfAccessConfigFromEnv(): CfAccessConfig | null {
  const teamDomain = process.env.CF_ACCESS_TEAM_DOMAIN?.trim();
  const audience = process.env.CF_ACCESS_AUD?.trim();
  if (!teamDomain || !audience) return null;
  return { teamDomain, audience };
}

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function getAccessJwks(teamDomain: string) {
  const existing = jwksCache.get(teamDomain);
  if (existing) return existing;
  const jwks = createRemoteJWKSet(new URL(`https://${teamDomain}/cdn-cgi/access/certs`));
  jwksCache.set(teamDomain, jwks);
  return jwks;
}

export async function verifyCloudflareAccessJwt(
  token: string,
  config: CfAccessConfig,
  verify: typeof jwtVerify = jwtVerify,
  getJwks: (teamDomain: string) => ReturnType<typeof createRemoteJWKSet> = getAccessJwks,
): Promise<boolean> {
  const issuer = `https://${config.teamDomain}`;
  const options: JWTVerifyOptions = {
    audience: config.audience,
    issuer,
  };
  try {
    await verify(token, getJwks(config.teamDomain), options);
    return true;
  } catch {
    return false;
  }
}