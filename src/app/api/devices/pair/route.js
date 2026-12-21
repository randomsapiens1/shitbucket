import { createClient } from "@supabase/supabase-js";

const PLATFORMS = ["vela", "watchos", "wearos", "garmin", "android", "other"];

// Authenticated by the user's own Supabase session token (there's no cookie-based
// session to read here - src/lib/supabase.js persists to localStorage, not cookies -
// so the client must send Authorization: Bearer <access_token> from getSession()).
export async function POST(req) {
  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return Response.json({ error: "Missing session token." }, { status: 401 });
  }
  const jwt = match[1].trim();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return Response.json({ error: "Supabase is not configured." }, { status: 500 });
  }

  const authClient = createClient(supabaseUrl, anonKey);
  const { data: { user }, error: userError } = await authClient.auth.getUser(jwt);
  if (userError || !user) {
    return Response.json({ error: "Invalid or expired session." }, { status: 401 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const deviceName = typeof body?.device_name === "string" ? body.device_name.trim() : "";
  if (!deviceName || deviceName.length > 64) {
    return Response.json({ error: "device_name is required and must be at most 64 characters." }, { status: 400 });
  }

  const platform = typeof body?.platform === "string" && PLATFORMS.includes(body.platform) ? body.platform : null;

  // Scoped with the caller's own JWT so the RPC's auth.uid() resolves to them and the
  // token row is created under their account, not this server process.
  const userScopedClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });

  const { data: token, error: rpcError } = await userScopedClient.rpc("create_device_token", {
    p_device_name: deviceName,
    p_platform: platform,
  });

  if (rpcError) {
    return Response.json({ error: rpcError.message || "Failed to create device token." }, { status: 500 });
  }

  const origin = new URL(req.url).origin;

  return Response.json({
    token,
    device_name: deviceName,
    platform,
    api_url: `${origin}/api/workouts/sets`,
  });
}
