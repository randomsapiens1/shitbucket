"use client";
import { useEffect, useRef } from "react";

// Quick actions from the bottom bar's "+" grid: the app switches to the right page,
// then that page opens its own form. The request is kept for a moment so a page that
// mounts after the switch can still pick it up.
const EVENT = "sb:quick-action";
const FRESH_MS = 3000;
let pending = null;

export function requestQuickAction(type) {
  pending = { type, at: Date.now() };
  window.dispatchEvent(new CustomEvent(EVENT, { detail: type }));
}

function take(type) {
  if (pending && pending.type === type && Date.now() - pending.at < FRESH_MS) {
    pending = null;
    return true;
  }
  return false;
}

// Run `handler` when the given quick action is requested (now, or just before this mounted)
export function useQuickAction(type, handler) {
  const ref = useRef(handler);
  useEffect(() => { ref.current = handler; });

  useEffect(() => {
    // Let the page finish laying out before opening anything
    const run = () => setTimeout(() => ref.current(), 60);
    if (take(type)) run();
    function onEvent(e) {
      if (e.detail === type && take(type)) run();
    }
    window.addEventListener(EVENT, onEvent);
    return () => window.removeEventListener(EVENT, onEvent);
  }, [type]);
}
