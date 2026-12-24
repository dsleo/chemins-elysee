import type { Metadata } from "next";
import { ScenarioHome } from "../components/trajectories/ScenarioHome";
import { SiteHeader } from "../components/SiteHeader";
import { pageMetadata } from "../lib/metadata";

export const metadata: Metadata = pageMetadata(
  "Présidentielle 2027, campagnes simulées",
  "Résultats et méthode des campagnes présidentielles simulées de 2017, 2022 et 2027.",
);

export default function HomePage() {
  return (
    <>
      <SiteHeader active="home" />
      <ScenarioHome />
    </>
  );
}
