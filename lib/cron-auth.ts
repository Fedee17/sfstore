import { timingSafeEqual } from "node:crypto";

/** True only for Vercel's scheduler, which sends CRON_SECRET. Without a proper secret nothing is accepted. */
export function isCronRequest(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return secret.length >= 16 && given.length === expected.length && timingSafeEqual(given, expected);
}
