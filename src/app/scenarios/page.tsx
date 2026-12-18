import type { Metadata } from "next";
import { ScenarioLab } from "../../components/trajectories/ScenarioLab";
import { RadarHeader } from "../../components/radar/RadarHeader";
import { pageMetadata } from "../../lib/metadata";
import "../../components/radar/radar.css";

export const metadata: Metadata = pageMetadata(
  "Scénarios conditionnels",
  "Explorez un parcours d’événements fixe et les hypothèses de transfert de voix qui modifient les parts de choix.",
);

export default function ScenariosPage() {
  return (
    <>
      <RadarHeader active="scenario" />
      <ScenarioLab />
    </>
  );
}
