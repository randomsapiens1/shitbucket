"use client";
import { useEffect, useState } from "react";
import { createDeviceToken } from "@/lib/db";
import { copyToClipboard } from "@/lib/utils";

// The Android app's package and the link scheme its connect screen listens on
const ANDROID_PACKAGE = "com.shitbucket.twa";
const connectLink = (token) =>
  `intent://connect?token=${encodeURIComponent(token)}#Intent;scheme=shitbucket;package=${ANDROID_PACKAGE};end`;

const TEXT = "text-[calc((12/12)*var(--base-font-size))]";

// Settings → Android widgets: pairs the phone so the Workout, Period and To-do
// home-screen widgets can read this account. Pairing makes a device token (listed
// under Devices, where it can be revoked) and hands it to the app through a link.
export default function WidgetsSection() {
  const [isAndroid, setIsAndroid] = useState(false);
  const [token, setToken] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { setIsAndroid(/Android/i.test(navigator.userAgent)); }, []);

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      const res = await createDeviceToken("Android widgets", "android");
      setToken(res.token);
    } catch (e) {
      setError(e.message || "Could not connect. Try again.");
    }
    setBusy(false);
  }

  return (
    <section id="widgets">
      <h2 className="text-[calc((13/12)*var(--base-font-size))] font-bold text-bucket-text-dim uppercase tracking-widest mb-4">Android widgets</h2>
      <div className="bg-bucket-card border border-bucket-border rounded-2xl p-6 space-y-4">
        <p className={`${TEXT} text-bucket-text-dim`}>
          Add the Workout, Period or To-do widget from your home screen&apos;s widget list (long-press the home screen → Widgets → ShitBucket). Connect once so they can show your data.
        </p>

        {!token && (
          <button
            onClick={connect}
            disabled={busy}
            className="w-full text-[calc((13/12)*var(--base-font-size))] font-semibold py-2.5 rounded-xl bg-bucket-accent text-black disabled:opacity-40"
          >
            {busy ? "Connecting…" : "Connect widgets"}
          </button>
        )}

        {token && (
          <div className="space-y-3">
            {isAndroid ? (
              <a
                href={connectLink(token)}
                className="block text-center w-full text-[calc((13/12)*var(--base-font-size))] font-semibold py-2.5 rounded-xl bg-bucket-accent text-black"
              >
                Finish in the ShitBucket app
              </a>
            ) : (
              <p className={`${TEXT} text-bucket-text-dim`}>Open this page on your Android phone to finish, or paste this code into the widget&apos;s connect screen:</p>
            )}
            <div className="flex items-center gap-2">
              <code className={`flex-1 min-w-0 truncate ${TEXT} bg-bucket-bg border border-bucket-border rounded-lg px-3 py-2`}>{token}</code>
              <button
                onClick={() => { copyToClipboard(token); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
                className={`shrink-0 ${TEXT} font-semibold px-3 py-2 rounded-lg bg-bucket-bg border border-bucket-border`}
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        )}

        {error && <p className={`${TEXT} text-red-400`}>{error}</p>}
      </div>
    </section>
  );
}
