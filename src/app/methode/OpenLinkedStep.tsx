"use client";
import { useEffect } from "react";

/** Opens the step named in the address (/methode#s5): browsers do not unfold a linked <details> themselves. */
export function OpenLinkedStep() {
  useEffect(() => {
    const open = () => {
      const step = document.getElementById(location.hash.slice(1));
      if (step instanceof HTMLDetailsElement) { step.open = true; step.scrollIntoView(); }
    };
    open();
    addEventListener("hashchange", open);
    return () => removeEventListener("hashchange", open);
  }, []);
  return null;
}
