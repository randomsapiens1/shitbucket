"use client";
import { useState } from "react";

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


// "sb-fade-in" once `key` has changed since the first render, so content fades only when
// you move (e.g. to another day), never on the way into a page.
export function useFadeOnChange(key) {
  const [first] = useState(key);
  return key === first ? "" : "sb-fade-in";
}
