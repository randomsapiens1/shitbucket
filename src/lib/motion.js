"use client";
import { useState } from "react";
import { flushSync } from "react-dom";

// Which way to slide new content in when `key` (e.g. a week's first date, "YYYY-MM-DD")
// changes: later keys come in from the right, earlier ones from the left.
// Returns a class for an element keyed on `key`; empty on first render.
export function useSlideDirection(key) {
  const [prev, setPrev] = useState(key);
  const [cls, setCls] = useState("");
  if (prev !== key) {
    setPrev(key);
    setCls(key > prev ? "sb-slide-from-right" : "sb-slide-from-left");
  }
  return cls;
}

// Run a screen change inside a View Transition (soft crossfade, see globals.css).
// Falls back to a plain update where the API isn't available or motion is reduced.
export function withViewTransition(update) {
  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (typeof document === "undefined" || !document.startViewTransition || reduced) {
    update();
    return;
  }
  const root = document.documentElement;
  root.classList.add("sb-vt");
  const transition = document.startViewTransition(() => {
    flushSync(update);
  });
  transition.finished.finally(() => root.classList.remove("sb-vt"));
}
