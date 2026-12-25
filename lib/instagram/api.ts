/**
 * Instagram API with Instagram Login, for the store's own account only (owner request 25/12/2026). Server side: every
 * call carries the access token, so addresses and Instagram's error texts are never logged or returned.
 */
const HOST = "https://graph.instagram.com";
const API = `${HOST}/v27.0`;
/** Reels read from the account: enough for the home and to choose from in the admin. */
export const REELS_READ = 24;
const PAGES = 3;
const DAY = 86_400_000;

export type InstagramReel = {
  id: string;
  title: string;
  permalink: string;
  /** Null when Instagram keeps the file (music under licence): the reel can only be watched there. */
  video: string | null;
  cover: string | null;
  publishedAt: string;
};
export type InstagramFailure = "TOKEN_REJECTED" | "FIELD_REJECTED" | "UNAVAILABLE";
export class InstagramError extends Error {
  readonly reason: InstagramFailure;
  constructor(reason: InstagramFailure) { super(`INSTAGRAM_${reason}`); this.reason = reason; }
}

type Fetch = typeof fetch;
type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown) => typeof value === "string" ? value : "";
/** Accepts what Meta issues; it also keeps pasted sentences or addresses out. */
export const isInstagramToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_.|-]{50,1000}$/.test(value);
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
  // Code 190: the token expired, was revoked or is not one.
  if (isObject(body) && isObject(body.error) && body.error.code === 190) throw new InstagramError("TOKEN_REJECTED");
  if (isObject(body) && isObject(body.error) && body.error.code === 100) throw new InstagramError("FIELD_REJECTED");
  if (status !== 200 || !isObject(body)) throw new InstagramError("UNAVAILABLE");
  return body;
}

/** The account a token belongs to. */
export async function readInstagramAccount(token: string, fetcher: Fetch = fetch) {
  const body = await call(`${API}/me`, { fields: "user_id,username", access_token: token }, fetcher);
  const source = Array.isArray(body.data) && isObject(body.data[0]) ? body.data[0] : body;
  const id = String(source.user_id ?? ""), username = text(source.username);
  if (!isMediaId(id) || !username) throw new InstagramError("UNAVAILABLE");
  return { id, username };
}

const BASIC_FIELDS = "id,media_type,media_url,permalink,thumbnail_url,timestamp";

/**
 * The latest reels, newest first. All or nothing: a page that fails throws. Meta's guide lists the caption and the
 * product type only for its other login, so an account that refuses them is read without them (generic titles).
 */
export async function readInstagramReels(accountId: string, token: string, fetcher: Fetch = fetch): Promise<InstagramReel[]> {
  try {
    return await readPages(accountId, token, `${BASIC_FIELDS},caption,media_product_type`, fetcher);
  } catch (error) {
    if (!(error instanceof InstagramError) || error.reason !== "FIELD_REJECTED") throw error;
    return readPages(accountId, token, BASIC_FIELDS, fetcher);
  }
}

async function readPages(accountId: string, token: string, fields: string, fetcher: Fetch): Promise<InstagramReel[]> {
  const reels = new Map<string, InstagramReel>();
  let after = "";
  for (let page = 0; page < PAGES && reels.size < REELS_READ; page++) {
    const body = await call(`${API}/${accountId}/media`, {
      fields, limit: "25", ...(after ? { after } : {}), access_token: token,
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

/** A token lasts 60 days and can be renewed once it is a day old; it is renewed every week, so it never gets close. */
export function tokenRefreshDue(connection: { connected_at: string; refreshed_at: string | null }, now = new Date()) {
  const since = Date.parse(connection.refreshed_at ?? connection.connected_at);
  return now.getTime() - since >= (connection.refreshed_at ? 7 * DAY : 1.1 * DAY);
}
export const newTokenExpiry = (now = new Date()) => new Date(now.getTime() + 60 * DAY).toISOString();

export async function refreshInstagramToken(token: string, fetcher: Fetch = fetch, now = new Date()) {
  const body = await call(`${HOST}/refresh_access_token`, { grant_type: "ig_refresh_token", access_token: token }, fetcher);
  const seconds = body.expires_in;
  if (!isInstagramToken(body.access_token) || typeof seconds !== "number" || !(seconds > 0 && seconds <= 100 * 86_400)) throw new InstagramError("UNAVAILABLE");
  return { token: body.access_token, expiresAt: new Date(now.getTime() + seconds * 1000).toISOString() };
}
