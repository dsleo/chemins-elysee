import type { Metadata } from "next";
import { PossibilityGraph } from "../../components/trajectories/PossibilityGraph";
import { SiteHeader } from "../../components/SiteHeader";
import { pageMetadata } from "../../lib/metadata";

export const metadata: Metadata = pageMetadata(
  "Trajectoires",
  "Explorez les parcours simulés des campagnes présidentielles de 2017, 2022 et 2027.",
);

export default function TrajectoriesPage() {
  return (
    <>
      <SiteHeader active="paths" />
      <PossibilityGraph />
    </>
  );
}
