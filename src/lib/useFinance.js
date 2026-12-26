"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { fetchFinance } from "./financeDb";

// The shared space for one month or year, kept in step with the other person's changes.
// status: loading | none (not in a space) | ready | error
export function useFinance(period) {
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const data = await fetchFinance(period);
      if (request === latest.current) setState({ status: data ? "ready" : "none", data, error: null });
    } catch (e) {
      console.error("Failed to load shared money:", e);
      // Keep showing what we have if a refresh fails
      if (request === latest.current) setState(s => ({ ...s, status: s.data ? "ready" : "error", error: e.message }));
    }
  }, [period]);

  const reloadRef = useRef(reload);
  useEffect(() => {
    reloadRef.current = reload;
    reload();
  }, [reload]);

  // The database bumps the space's row on every change inside it
  const spaceId = state.data?.space.id;
  useEffect(() => {
    if (!spaceId) return;
    let timer;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => reloadRef.current(), 150);
    };
    const channel = supabase
      .channel(`money-${spaceId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "finance_spaces", filter: `id=eq.${spaceId}` }, soon)
      // Also after a dropped connection comes back, for anything missed while away
      .subscribe(status => { if (status === "SUBSCRIBED") soon(); });
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [spaceId]);

  // Phones pause the live connection in the background
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") reloadRef.current(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, []);

  return { ...state, reload };
}
