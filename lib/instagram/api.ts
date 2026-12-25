/**
 * Instagram API with unified login, for the store's own account only (owner request 25/12/2026); it is the one Meta
 * gives to new apps. Server side: every call carries the access token, so addresses and error texts are never logged
 * or returned.
 */
const API = "https://graph.facebook.com/v27.0";
/** Reels read from the account: enough to fill the home although many cannot be played outside Instagram. */
export const REELS_READ = 48;
const PAGES = 3;

export type InstagramReel = {
  id: string;
  title: string;
  permalink: string;
  /** Null when Instagram keeps the file (music under licence): the reel can only be watched there. */
  video: string | null;
  cover: string | null;
  publishedAt: string;
};
export type InstagramFailure = "TOKEN_REJECTED" | "UNAVAILABLE";
export class InstagramError extends Error {
  readonly reason: InstagramFailure;
  constructor(reason: InstagramFailure) { super(`INSTAGRAM_${reason}`); this.reason = reason; }
}

type Fetch = typeof fetch;
type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown) => typeof value === "string" ? value : "";
/** Accepts what Meta issues; it also keeps pasted sentences or addresses out. */
export const isInstagramToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_.|-]{50,4000}$/.test(value);
export const isMediaId = (value: unknown): value is string => typeof value === "string" && /^[0-9]{1,30}$/.test(value);

function httpsUrl(value: unknown, hosts: RegExp) {
  try {
    const url = new URL(text(value));
    return url.protocol === "https:" && hosts.test(url.hostname) ? url.href : null;
  } catch { return null; }
}
const FILE_HOSTS = /(^|\.)(cdninstagram\.com|fbcdn\.net)$/;
const PAGE_HOST = /^(www\.)?instagram\.com$/;

/** First line of the caption that says something, without hashtags, cut at a word. */
export function reelTitle(caption: unknown) {
  const line = text(caption).split(/\r?\n/).map(part => part.replace(/#[\p{L}\p{N}_]+/gu, "").replace(/\s+/g, " ").trim()).find(part => /[\p{L}\p{N}]/u.test(part));
  if (!line) return "Reel de Instagram";
  if (line.length <= 80) return line;
  return line.slice(0, 80).replace(/\s+\S*$/, "") + "…";
}

/** A reel, or null for photos, carousels and anything incomplete. */
export function parseReel(value: unknown): InstagramReel | null {
  if (!isObject(value) || !isMediaId(value.id) || value.media_type !== "VIDEO") return null;
  const permalink = httpsUrl(value.permalink, PAGE_HOST), published = Date.parse(text(value.timestamp).replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  if (!permalink || !Number.isFinite(published)) return null;
  if (value.media_product_type ? value.media_product_type !== "REELS" : !permalink.includes("/reel/")) return null;
  return {
    id: value.id, title: reelTitle(value.caption), permalink, publishedAt: new Date(published).toISOString(),
    video: httpsUrl(value.media_url, FILE_HOSTS), cover: httpsUrl(value.thumbnail_url, FILE_HOSTS),
  };
}

async function call(base: string, params: Record<string, string>, fetcher: Fetch): Promise<Json> {
  let body: unknown, status: number;
  try {
    const response = await fetcher(`${base}?${new URLSearchParams(params)}`, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
    status = response.status;
    body = await response.json();
  } catch { throw new InstagramError("UNAVAILABLE"); }
  // 190: the token expired, was revoked or is not one. 10 and 200: it was issued without the permission to read.
  if (isObject(body) && isObject(body.error) && [190, 10, 200].includes(Number(body.error.code))) throw new InstagramError("TOKEN_REJECTED");
  if (status !== 200 || !isObject(body)) throw new InstagramError("UNAVAILABLE");
  return body;
}

/** The accounts shared with a token: usually one, but a business can share several. */
export async function readInstagramAccounts(token: string, fetcher: Fetch = fetch) {
  const body = await call(`${API}/me/assigned_instagram_accounts`, { fields: "id,username", access_token: token }, fetcher);
  if (!Array.isArray(body.data)) throw new InstagramError("UNAVAILABLE");
  return body.data.flatMap((item: unknown) => isObject(item) && isMediaId(item.id) && text(item.username) ? [{ id: item.id, username: text(item.username) }] : []);
}

/** The latest reels, newest first. All or nothing: a page that fails throws. */
export async function readInstagramReels(accountId: string, token: string, fetcher: Fetch = fetch): Promise<InstagramReel[]> {
  const reels = new Map<string, InstagramReel>();
  let after = "";
  for (let page = 0; page < PAGES && reels.size < REELS_READ; page++) {
    const body = await call(`${API}/${accountId}/media`, {
      fields: "id,caption,media_type,media_product_type,media_url,permalink,thumbnail_url,timestamp", limit: "25", ...(after ? { after } : {}), access_token: token,
    }, fetcher);
    if (!Array.isArray(body.data)) throw new InstagramError("UNAVAILABLE");
    for (const item of body.data) { const reel = parseReel(item); if (reel) reels.set(reel.id, reel); }
    const paging = isObject(body.paging) ? body.paging : {};
    const next = isObject(paging.cursors) ? text(paging.cursors.after) : "";
    if (!next || !paging.next || next === after) break;
    after = next;
  }
  return [...reels.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, REELS_READ);
}
