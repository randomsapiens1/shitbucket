"use client";
import { useEffect, useState } from "react";

// Laptop-width screens (1024px and up) get the notes-style layout and the formatting toolbar
const QUERY = "(min-width: 1024px)";

export function useIsDesktop() {
  const [is, setIs] = useState(() => typeof window !== "undefined" && window.matchMedia(QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const onChange = () => setIs(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return is;
}
