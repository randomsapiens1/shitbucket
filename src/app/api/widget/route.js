import { isDateKey } from "@/lib/workoutLog";
import { bearerToken, anonClient, rpcStatus, buildWidgetPayload } from "@/lib/widgetData";

// GET /api/widget?today=YYYY-MM-DD — data for the Android home-screen widgets.
// Auth: `Authorization: Bearer <device token>` from Settings → Android widgets.
export async function GET(req) {
  const token = bearerToken(req);
  if (!token) return Response.json({ error: "Missing device token." }, { status: 401 });

  const todayParam = new URL(req.url).searchParams.get("today");
  const today = todayParam && isDateKey(todayParam) ? todayParam : undefined;

  const { data, error } = await anonClient().rpc("widget_snapshot", { p_token: token });
  if (error) {
    return Response.json({ error: error.code === "28000" ? "Invalid or revoked token." : "Failed to load." }, { status: rpcStatus(error) });
  }

  return Response.json(buildWidgetPayload(data, today), { headers: { "Cache-Control": "no-store" } });
}
