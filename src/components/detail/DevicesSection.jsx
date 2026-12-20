"use client";
import { useState, useEffect } from "react";
import { fetchDeviceTokens, createDeviceToken, revokeDeviceToken } from "@/lib/db";
import { copyToClipboard, timeAgo } from "@/lib/utils";

const PLATFORMS = [
  { value: "", label: "Other / unspecified" },
  { value: "vela", label: "Mi Band (Vela)" },
  { value: "watchos", label: "Apple Watch" },
  { value: "wearos", label: "Wear OS" },
  { value: "garmin", label: "Garmin" },
];

export default function DevicesSection() {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deviceName, setDeviceName] = useState("");
  const [platform, setPlatform] = useState("");
  const [pairing, setPairing] = useState(false);
  const [pairError, setPairError] = useState(null);
  const [newPairing, setNewPairing] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchDeviceTokens()
      .then(setDevices)
      .catch(e => console.error("Failed to load devices:", e))
      .finally(() => setLoading(false));
  }, []);

  async function handlePair(e) {
    e.preventDefault();
    if (!deviceName.trim()) return;
    setPairing(true);
    setPairError(null);
    try {
      const result = await createDeviceToken(deviceName.trim(), platform);
      setNewPairing(result);
      setDeviceName("");
      setPlatform("");
      const refreshed = await fetchDeviceTokens();
      setDevices(refreshed);
    } catch (e) {
      setPairError(e.message || "Failed to pair device");
    }
    setPairing(false);
  }

  function handleCopy() {
    copyToClipboard(newPairing.token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleRevoke(id) {
    try {
      await revokeDeviceToken(id);
      setDevices(prev => prev.filter(d => d.id !== id));
    } catch (e) {
      console.error("Failed to revoke device:", e);
    }
  }

  return (
    <section>
      <h2 className="text-[calc((13/12)*var(--base-font-size))] font-bold text-bucket-text-dim uppercase tracking-widest mb-4">Devices</h2>
      <div className="bg-bucket-card border border-bucket-border rounded-2xl p-6 space-y-6">
        <p className="text-[calc((12/12)*var(--base-font-size))] text-bucket-text-dim">
          Pair a wearable (Mi Band, Apple Watch, Wear OS, Garmin…) to log workout sets directly into your account.
        </p>

        {newPairing && (
          <div className="bg-bucket-bg border border-bucket-accent rounded-xl p-4 space-y-3">
            <p className="text-[calc((12/12)*var(--base-font-size))] font-semibold text-bucket-accent">
              &quot;{newPairing.device_name}&quot; paired — copy this token now, it won&apos;t be shown again
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 min-w-0 truncate text-[calc((12/12)*var(--base-font-size))] bg-bucket-card border border-bucket-border rounded-lg px-3 py-2">
                {newPairing.token}
              </code>
              <button
                onClick={handleCopy}
                className="shrink-0 text-[calc((12/12)*var(--base-font-size))] font-semibold px-3 py-2 rounded-lg bg-bucket-accent text-black"
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="text-[calc((11/12)*var(--base-font-size))] text-bucket-text-dim break-all">
              API URL: {newPairing.api_url}
            </p>
          </div>
        )}

        {!loading && devices.length === 0 && !newPairing && (
          <p className="text-[calc((12/12)*var(--base-font-size))] text-bucket-text-dim">No devices paired yet.</p>
        )}

        {devices.length > 0 && (
          <div className="space-y-2">
            {devices.map(d => (
              <div key={d.id} className="flex items-center justify-between bg-bucket-bg border border-bucket-border rounded-xl px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[calc((13/12)*var(--base-font-size))] font-semibold truncate">{d.device_name}</p>
                  <p className="text-[calc((11/12)*var(--base-font-size))] text-bucket-text-dim">
                    {d.token_prefix}… · {d.last_seen_at ? `last synced ${timeAgo(d.last_seen_at)}` : "never synced"}
                  </p>
                </div>
                <button
                  onClick={() => handleRevoke(d.id)}
                  className="shrink-0 text-bucket-text-dim hover:text-red-400 text-[calc((18/12)*var(--base-font-size))] leading-none transition font-bold ml-3"
                  title="Revoke"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handlePair} className="space-y-3 pt-2 border-t border-bucket-border">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={deviceName}
              onChange={e => setDeviceName(e.target.value)}
              placeholder="Device name (e.g. Mi Band 10)"
              className="flex-1 text-[calc((13/12)*var(--base-font-size))] bg-bucket-bg border border-bucket-border rounded-lg px-3 py-2 outline-none focus:border-bucket-accent"
            />
            <select
              value={platform}
              onChange={e => setPlatform(e.target.value)}
              className="text-[calc((13/12)*var(--base-font-size))] bg-bucket-bg border border-bucket-border rounded-lg px-3 py-2 outline-none focus:border-bucket-accent"
            >
              {PLATFORMS.map(p => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </div>
          {pairError && <p className="text-[calc((11/12)*var(--base-font-size))] text-red-400">{pairError}</p>}
          <button
            type="submit"
            disabled={pairing || !deviceName.trim()}
            className="w-full text-[calc((13/12)*var(--base-font-size))] font-semibold py-2.5 rounded-xl bg-bucket-accent text-black disabled:opacity-40"
          >
            {pairing ? "Pairing…" : "Pair a device"}
          </button>
        </form>
      </div>
    </section>
  );
}
