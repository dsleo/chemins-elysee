import type { Metadata } from "next";
import { PossibilityGraph } from "../../components/trajectories/PossibilityGraph";
import { RadarHeader } from "../../components/radar/RadarHeader";
import { pageMetadata } from "../../lib/metadata";
import "../../components/radar/radar.css";

export const metadata: Metadata = pageMetadata(
  "Scénarios conditionnels",
  "Explorez les parcours simulés et les événements observés des campagnes présidentielles de 2017, 2022 et 2027.",
);

export default function ScenariosPage() {
  return (
    <>
      <RadarHeader active="scenario" />
      <PossibilityGraph />
    </>
  );
}
