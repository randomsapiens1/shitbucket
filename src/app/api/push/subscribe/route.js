import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

// Resolves the signed-in user from the browser's Supabase access token
async function getUserId(req) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await getSupabaseAdmin().auth.getUser(token);
  return error ? null : data.user?.id || null;
}

function isValidTimezone(tz) {
  try { Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
}

export async function POST(req) {
  const userId = await getUserId(req);
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });

  const { subscription, timezone } = await req.json().catch(() => ({}));
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (!endpoint || !p256dh || !auth || !/^https:\/\//.test(endpoint)) {
    return Response.json({ error: "Invalid subscription." }, { status: 400 });
  }

  const { error } = await getSupabaseAdmin()
    .from("push_subscriptions")
    .upsert(
      { user_id: userId, endpoint, p256dh, auth, timezone: isValidTimezone(timezone) ? timezone : "UTC" },
      { onConflict: "endpoint" }
    );
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}

export async function DELETE(req) {
  const userId = await getUserId(req);
  if (!userId) return Response.json({ error: "Not signed in." }, { status: 401 });

  const { endpoint } = await req.json().catch(() => ({}));
  if (!endpoint) return Response.json({ error: "Missing endpoint." }, { status: 400 });

  const { error } = await getSupabaseAdmin()
    .from("push_subscriptions")
    .delete()
    .eq("user_id", userId)
    .eq("endpoint", endpoint);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
