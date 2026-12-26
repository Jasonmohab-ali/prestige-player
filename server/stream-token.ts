export interface StreamKey {
  /** "id" from the response to POST /accounts/{account}/stream/keys. */
  id: string;
  /** "jwk" from the same response, unchanged (base64). */
  jwk: string;
}

export interface TokenOptions {
  /** Validity in seconds. One hour by default. */
  expiresIn?: number;
  /** Country codes where the video may play. Empty means everywhere. */
  countries?: string[];
}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

/** Signs a viewing token for Cloudflare Stream. Run this only on the server. */
export async function signStreamToken(videoId: string, key: StreamKey, options: TokenOptions = {}): Promise<string> {
  const encoder = new TextEncoder();
  const encode = (value: unknown) => base64Url(encoder.encode(JSON.stringify(value)));
  const { expiresIn = 3600, countries = [] } = options;
  const payload = {
    sub: videoId,
    kid: key.id,
    exp: Math.floor(Date.now() / 1000) + expiresIn,
    ...(countries.length > 0 && {
      accessRules: [{ type: 'ip.geoip.country', action: 'allow', country: countries }, { type: 'any', action: 'block' }],
    }),
  };
  const unsigned = `${encode({ alg: 'RS256', kid: key.id })}.${encode(payload)}`;
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const privateKey = await crypto.subtle.importKey('jwk', JSON.parse(atob(key.jwk)) as JsonWebKey, algorithm, false, ['sign']);
  const signature = await crypto.subtle.sign(algorithm.name, privateKey, encoder.encode(unsigned));
  return `${unsigned}.${base64Url(new Uint8Array(signature))}`;
}
