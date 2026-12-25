import { isCronRequest } from "@/lib/cron-auth";
import { InstagramError } from "@/lib/instagram/api";
import { maintainInstagram } from "@/services/instagram";

/**
 * Vercel schedule «instagram» (every six hours, vercel.json): keeps the token of the store's account alive and the
 * reels of the home fresh. Fail-closed: any failure keeps the saved token and the reels already shown.
 */
export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (!isCronRequest(request)) return Response.json({ code: "UNAUTHORIZED" }, { status: 401, headers });
  try {
    return Response.json({ status: await maintainInstagram() }, { headers });
  } catch (error) {
    const code = error instanceof InstagramError ? error.message : "INSTAGRAM_MAINTENANCE_FAILED";
    console.error(code);
    return Response.json({ code }, { status: 502, headers });
  }
}
