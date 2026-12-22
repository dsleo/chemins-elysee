import raw2017 from "../../data/scenario-ensemble-2017.json";
import raw2022 from "../../data/scenario-ensemble-2022.json";
import raw2027 from "../../data/scenario-ensemble-2027.json";
import { pollCandidates } from "../../data/chartData";

export type Year = 2017 | 2022 | 2027;
export const years: Year[] = [2027, 2022, 2017];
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
  /** Past elections only: candidate names, and what happened (shares of valid votes, in percent). */
  names?: Record<string, string>;
  observed?: { firstRound: Record<string, number>; runoff: Record<string, number>; finalists: string[]; winner: string };
};
export const ensembles: Record<Year, Ensemble> = {
  2017: raw2017 as unknown as Ensemble,
  2022: raw2022 as unknown as Ensemble,
  2027: raw2027 as unknown as Ensemble,
};

export const candidateName = (ensemble: Ensemble, id: string) =>
  ensemble.names?.[id] ?? pollCandidates.find(c => c.id === id)?.name ?? (id === "bardella" ? "Jordan Bardella" : id);
// Past elections carry full names only; the family name is everything after the first word.
export const candidateShort = (ensemble: Ensemble, id: string) =>
  ensemble.names?.[id]?.split(" ").slice(1).join(" ") ?? pollCandidates.find(c => c.id === id)?.short ?? (id === "bardella" ? "Bardella" : id);
/** The candidate whose share places the lines horizontally. */
export const anchorId = (ensemble: Ensemble) => "le-pen" in ensemble.baselineShares ? "le-pen" : "marine-le-pen";

const noon = (iso: string) => new Date(`${iso}T12:00:00Z`);
export const addDays = (iso: string, days: number) => new Date(noon(iso).getTime() + days * 864e5).toISOString().slice(0, 10);
export const weekStart = (ensemble: Ensemble, week: number) => addDays(ensemble.provenance.start, week * 7);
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
/**
 * The events that moved the most share in one campaign: the largest simulated candidate (or
 * abstention) change, or everything a withdrawing candidate held the week before.
 */
export const strongestEvents = (ensemble: Ensemble, path: EnsemblePath, limit = 5) =>
  path.events.flatMap((event, index) => {
    const withdrawal = event.type === "withdrawal" || event.type === "withdrawal_with_endorsement";
    const held = withdrawal ? (event.week ? path.weeks[event.week - 1].shares : ensemble.baselineShares)[event.actors[0]] : undefined;
    const move = held !== undefined ? [event.actors[0], held] as const
      : Object.entries(event.effect ?? {}).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    return move ? [{ event, id: move[0], size: move[1], key: index }] : [];
  }).sort((a, b) => Math.abs(b.size) - Math.abs(a.size)).slice(0, limit);
export const duelKey = (finalists: string[]) => [...finalists].sort().join("|");
export const hasWithdrawal = (path: EnsemblePath) => path.events.some(event => event.type === "withdrawal" || event.type === "withdrawal_with_endorsement");
export const groupFor = (path: EnsemblePath) => `${duelKey(path.runoff.finalists)}|${path.runoff.winner}|${hasWithdrawal(path) ? "withdrawal" : "no_withdrawal"}`;

export const eventLabels: Record<string, string> = { ticket_replacement: "Changement de candidat", "context:security": "Contexte de sécurité", "context:institutional": "Contexte institutionnel", "context:justice": "Contexte judiciaire", "context:social": "Contexte social", "context:economy": "Contexte économique", withdrawal_with_endorsement: "Retrait avec soutien", withdrawal: "Retrait", campaign_interview: "Entretien de campagne", campaign_visit: "Déplacement de campagne", agreement_ratified: "Accord politique", judicial_matter_opened: "Affaire judiciaire", investigation_opened: "Ouverture d’enquête", decision_issued: "Décision judiciaire", charge_issued: "Mise en examen", appeal_filed: "Appel", endorsement: "Soutien politique", proposal: "Proposition", statement: "Déclaration", debate: "Débat" };
export const eventName = (type: string) => eventLabels[type] ?? type.replaceAll("_", " ");
