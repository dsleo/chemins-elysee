import pollInputs from "../../../configs/trajectories/poll-inputs-2027.json";
import rawEnsemble from "../../data/scenario-ensemble-2027.json";

export type RunoffEvent = { id: string; title: string; logOddsShift: number };
/** `effect` is the simulated change in shares of registered voters; `byAge` is the change of its first entry per age band. */
export type SimulatedEvent = {
  week: number; type: string; actors: string[]; targets: string[];
  intensity?: string; effect?: Record<string, number>; byAge?: Record<string, number>; strong?: string; weak?: string;
  reception?: "popular" | "unpopular";
};
export type EnsemblePath = {
  seed: number;
  lineup: string;
  weeks: { week: number; shares: Record<string, number> }[];
  firstRound: Record<string, number>;
  events: SimulatedEvent[];
  runoff: { finalists: string[]; winner: string; shares: Record<string, number>; shocks: RunoffEvent[] };
};
export type EnsembleDuel = { key: string; candidates: string[]; count: number; wins: Record<string, number> };
export type EnsembleGroup = { key: string; duel: string; winner: string; withdrawal: boolean; count: number; exampleSeed: number };
export type Ensemble = {
  provenance: { paths: number; policy: string; firstRoundResponse: string; primarySeed: number; validationSeed: number; start: string };
  baselineShares: Record<string, number>;
  paths: EnsemblePath[];
  duels: EnsembleDuel[];
  winners: { candidate: string; count: number }[];
  pathGroups: EnsembleGroup[];
  lineups: { id: string; openCandidates: string[]; configurations: number; pollsters: number; paths: number; duels: { key: string; count: number }[]; winners: { candidate: string; count: number }[] }[];
  runoffAssumptions: { ownRetention: number; ownCrossVote: number; eliminatedTurnout: number; distanceScale: number; candidatePositions: Record<string, number>; baselineUncommitted: string; secondRoundDates: { first: string; second: string } };
  validation: { paths: number; maxDuelFrequencyDifference: number; maxWinnerFrequencyDifference: number } | null;
};
export const ensemble = rawEnsemble as unknown as Ensemble;
export const pollsAsOf: string = pollInputs.asOf;
// Calendar comes from the data: simulation start and the two round dates are never hardcoded in the views.
export const roundDates = ensemble.runoffAssumptions.secondRoundDates;
const noon = (iso: string) => new Date(`${iso}T12:00:00Z`);
export const addDays = (iso: string, days: number) => new Date(noon(iso).getTime() + days * 864e5).toISOString().slice(0, 10);
export const weekStart = (week: number) => addDays(ensemble.provenance.start, week * 7);
export const frDate = (iso: string, month: "short" | "long" = "short", year = false) => noon(iso).toLocaleDateString("fr-FR", { day: "numeric", month, ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
export type GroupedEvent = EnsemblePath["events"][number] & { count: number };
// Same week + type + actors + targets collapse into one row. Context events carry no actors, so two
// independent draws of "context:justice" in one week look identical even though they are distinct occurrences.
export const groupEvents = (events: EnsemblePath["events"]): GroupedEvent[] => {
  const rows = new Map<string, GroupedEvent>();
  for (const event of events) {
    const key = [event.week, event.type, event.actors.join(), event.targets.join()].join("|");
    const row = rows.get(key);
    if (row) row.count++; else rows.set(key, { ...event, count: 1 });
  }
  return [...rows.values()];
};
export const duelKey = (finalists: string[]) => [...finalists].sort().join("|");
export const hasWithdrawal = (path: EnsemblePath) => path.events.some(event => event.type === "withdrawal" || event.type === "withdrawal_with_endorsement");
export const groupFor = (path: EnsemblePath) => `${duelKey(path.runoff.finalists)}|${path.runoff.winner}|${hasWithdrawal(path) ? "withdrawal" : "no_withdrawal"}`;
