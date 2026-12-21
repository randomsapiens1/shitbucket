import { bearerToken, anonClient, rpcStatus } from "@/lib/widgetData";

// POST /api/widget/tasks { id, done } — tick a To-do task from the Android widget
export async function POST(req) {
  const token = bearerToken(req);
  if (!token) return Response.json({ error: "Missing device token." }, { status: 401 });

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const id = typeof body?.id === "string" ? body.id.slice(0, 64) : "";
  if (!id) return Response.json({ error: "id is required." }, { status: 400 });

  const { error } = await anonClient().rpc("widget_set_task", { p_token: token, p_task_id: id, p_done: body.done !== false });
  if (error) {
    return Response.json({ error: error.code === "28000" ? "Invalid or revoked token." : "Failed to update task." }, { status: rpcStatus(error) });
  }
  return Response.json({ ok: true });
}
