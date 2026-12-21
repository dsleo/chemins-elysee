import rawEnsemble from "../../data/scenario-ensemble-2027.json";

export type RunoffEvent = { id: string; title: string; logOddsShift: number };
export type EnsemblePath = {
  seed: number;
  weeks: { week: number; shares: Record<string, number> }[];
  events: { week: number; type: string; actors: string[]; targets: string[] }[];
  runoff: { finalists: string[]; winner: string; shares: Record<string, number>; shocks: RunoffEvent[] };
  unavailableOrdinaryResponses: number;
  recordHash: string;
};
export type EnsembleDuel = { key: string; candidates: string[]; count: number; wins: Record<string, number> };
export type EnsembleGroup = { key: string; duel: string; winner: string; withdrawal: boolean; count: number; exampleSeed: number };
export type Ensemble = {
  provenance: { paths: number; policy: string; firstRoundResponse: string; primarySeed: number; validationSeed: number; start: string };
  paths: EnsemblePath[];
  duels: EnsembleDuel[];
  winners: { candidate: string; count: number }[];
  pathGroups: EnsembleGroup[];
  runoffAssumptions: { ownRetention: number; ownCrossVote: number; eliminatedTurnout: number; distanceScale: number; candidatePositions: Record<string, number>; baselineUncommitted: string; secondRoundDates: { first: string; second: string } };
  validation: { paths: number; maxDuelFrequencyDifference: number; maxWinnerFrequencyDifference: number } | null;
};
export const ensemble = rawEnsemble as unknown as Ensemble;
// Calendar comes from the data: simulation start and the two round dates are never hardcoded in the views.
export const roundDates = ensemble.runoffAssumptions.secondRoundDates;
const noon = (iso: string) => new Date(`${iso}T12:00:00Z`);
export const addDays = (iso: string, days: number) => new Date(noon(iso).getTime() + days * 864e5).toISOString().slice(0, 10);
export const weekStart = (week: number) => addDays(ensemble.provenance.start, week * 7);
export const frDate = (iso: string, month: "short" | "long" = "short", year = false) => noon(iso).toLocaleDateString("fr-FR", { day: "numeric", month, ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
export const duelKey =(finalists: string[]) => [...finalists].sort().join("|");
export const hasWithdrawal = (path: EnsemblePath) => path.events.some(event => event.type === "withdrawal" || event.type === "withdrawal_with_endorsement");
export const groupFor = (path: EnsemblePath) => `${duelKey(path.runoff.finalists)}|${path.runoff.winner}|${hasWithdrawal(path) ? "withdrawal" : "no_withdrawal"}`;
