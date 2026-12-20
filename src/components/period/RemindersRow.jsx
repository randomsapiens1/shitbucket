"use client";
import { useEffect, useState } from "react";
import { pushSupported, needsInstallForPush, getPushSubscription, enablePush, disablePush } from "@/lib/push";

const INK = "#111111";
const MUTED = "rgba(0,0,0,0.5)";

// Push reminder: 2 days before the predicted period, and on the day
export default function RemindersRow() {
  const [state, setState] = useState("checking"); // checking | off | on | unsupported | install
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (needsInstallForPush()) { setState("install"); return; }
    if (!pushSupported()) { setState("unsupported"); return; }
    getPushSubscription()
      .then(sub => setState(sub && Notification.permission === "granted" ? "on" : "off"))
      .catch(() => setState("off"));
  }, []);

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      if (state === "on") { await disablePush(); setState("off"); }
      else { await enablePush(); setState("on"); }
    } catch (e) {
      setError(e.message || "Something went wrong.");
    }
    setBusy(false);
  }

  if (state === "checking") return null;

  return (
    <div className="py-3 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[15px] font-semibold" style={{ color: INK }}>Period reminders</p>
        <p className="text-[13px] leading-snug mt-0.5" style={{ color: MUTED }}>
          {state === "install"
            ? "Add ShitBucket to your home screen (Share → Add to Home Screen) to get reminders."
            : state === "unsupported"
            ? "This browser can't show notifications."
            : "A notification 2 days before your predicted period, and on the day."}
        </p>
        {error && <p className="text-[13px] mt-1" style={{ color: "#C2335C" }}>{error}</p>}
      </div>
      {(state === "on" || state === "off") && (
        <button
          onClick={toggle}
          disabled={busy}
          role="switch"
          aria-checked={state === "on"}
          aria-label="Period reminders"
          className="shrink-0 w-[52px] h-[32px] rounded-full relative transition-colors disabled:opacity-50"
          style={{ background: state === "on" ? "#E0457B" : "#E0E0E0" }}
        >
          <span
            className="absolute top-[3px] w-[26px] h-[26px] rounded-full bg-white shadow transition-all"
            style={{ left: state === "on" ? 23 : 3 }}
          />
        </button>
      )}
    </div>
  );
}
