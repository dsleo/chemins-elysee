import { useEffect, useState } from "react";
import type { Year } from "./ensemble-data";

/** The election on screen, kept in `?annee=` so it survives moving between the two scenario pages. */
export function useYear(): [Year, (year: Year) => void] {
  const [year, setYear] = useState<Year>(2027);
  useEffect(() => {
    const asked = Number(new URLSearchParams(window.location.search).get("annee"));
    if (asked === 2017 || asked === 2022) setYear(asked);
  }, []);
  const change = (next: Year) => {
    setYear(next);
    window.history.replaceState(null, "", next === 2027 ? window.location.pathname : `?annee=${next}`);
  };
  return [year, change];
}
