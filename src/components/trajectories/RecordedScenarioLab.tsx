"use client";

import { useMemo, useState } from "react";
import { pollCandidates } from "../../data/chartData";
import scenario from "../../data/scenario-lab-2027.json";
import { retentionDescription } from "./scenario-display";

type ReachCase = "none" | "half" | "full";
type EventStatus = "unavailable" | "structural" | "zero_control" | "not_exposed" | "applied";
const CASES: { id: ReachCase; label: string; detail: string }[] = [
  { id: "none", label: "0 %", detail: "Personne exposée" },
  { id: "half", label: "50 %", detail: "Une moitié exposée" },
  { id: "full", label: "100 %", detail: "Tout le panel exposé" },
];
const CHOICE_LABELS: Record<string, string> = {
  ...Object.fromEntries(pollCandidates.map((candidate) => [candidate.id, candidate.name])),
  abstention: "Abstention supposée",
  other: "Autres et intentions non exprimées",
};
const EVENT_LABELS: Record<string, string> = {
  "context:security": "Contexte de sécurité",
  "context:institutional": "Contexte institutionnel",
  "context:justice": "Contexte judiciaire",
  "context:social": "Contexte social",
  withdrawal_with_endorsement: "Retrait avec soutien",
  withdrawal: "Retrait de candidature",
  campaign_interview: "Entretien de campagne",
  campaign_visit: "Déplacement de campagne",
  agreement_ratified: "Accord politique",
  judicial_matter_opened: "Ouverture d’une affaire judiciaire",
  investigation_opened: "Ouverture d’une enquête",
  decision_issued: "Décision judiciaire",
  endorsement: "Soutien politique",
  proposal: "Proposition de campagne",
  statement: "Déclaration",
  debate: "Débat",
};
const STATUS_LABELS: Record<EventStatus, string> = {
  unavailable: "Réponse indisponible",
  structural: "Transfert structurel supposé",
  zero_control: "Intensité nulle supposée",
  not_exposed: "Aucune personne exposée",
  applied: "Réponse synthétique appliquée",
};
const INTENSITY: Record<string, string> = { zero: "nulle", ordinary: "ordinaire", high: "forte", extreme: "extrême" };
const formatShare = (value: number) => `${(value * 100).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const formatDelta = (value: number) => {
  const points = Math.abs(value) < 0.0005 ? 0 : value * 100;
  return `${points > 0 ? "+" : ""}${points.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} pt`;
};
const formatDate = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
};

export function RecordedScenarioLab() {
  const [reach, setReach] = useState<ReachCase>("half");
  const [selectedWeek, setSelectedWeek] = useState(1);
  const current = scenario.cases[reach];
  const week = current.weeks[selectedWeek];
  const events = useMemo(() => current.events.filter((event) => event.week === selectedWeek), [current, selectedWeek]);
  const choices = Object.keys(scenario.baseline.shares);
  const startingShares: Record<string, number> = scenario.baseline.shares;
  const zeroShares: Record<string, number> = week.zeroShares;
  const selectedShares: Record<string, number> | null = week.selectedShares;

  return <section className="recorded-lab" aria-labelledby="recorded-title">
    <div className="recorded-heading">
      <div>
        <p className="scenario-kicker">Parcours de référence · 2027</p>
        <h2 id="recorded-title">Lire un scénario, pas une prévision</h2>
        <p>Un parcours généré à partir d’un point de départ figé et d’hypothèses explicites. Tous les événements ci-dessous sont fictifs, y compris les épisodes judiciaires et les retraits.</p>
      </div>
      <div className="recorded-stamp"><span>État du parcours</span><strong>Exploratoire</strong><small>Ce n’est ni un sondage ni une prévision électorale.</small></div>
    </div>

    <div className="recorded-foundation">
      <div><span className="recorded-label">Point de départ</span><strong>Parts supposées des inscrits</strong><p>Référence du {formatDate(scenario.baseline.asOf)}. La participation, l’abstention et les intentions non exprimées sont des hypothèses : ce vecteur n’a pas été mesuré directement auprès des inscrits.</p></div>
      <div><span className="recorded-label">Population synthétique</span><strong>200 profils · données adultes INSEE</strong><p>Poids de population adulte par âge, sexe et région, pas poids d’électeurs inscrits. La couverture porte sur 96,8 % de la cible adulte du périmètre INSEE (France hors Mayotte) ; la Corse et les DROM sans profils restent hors du panel.</p></div>
      <div><span className="recorded-label">Sources du point de départ</span><strong>Deux enquêtes combinées</strong><p className="recorded-sources">{scenario.baseline.sources.map((source) => {
        const [from, to] = source.fieldwork.split(" to ");
        return <span key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.name}</a><br />{from && to ? `${formatDate(from)} – ${formatDate(to)}` : source.fieldwork}</span>;
      })}</p></div>
    </div>

    <div className="recorded-assumption" aria-label="Hypothèses et limites du scénario">
      <strong>Hypothèses et limites de ce parcours enregistré</strong>
      <span>Un seul parcours fictif{current.seed != null ? `, graine ${current.seed}` : ""}, avec {choices.length - 2} candidatures de travail. {current.impactGain != null ? `L’amplitude des réponses utilise un coefficient supposé de ${current.impactGain.toLocaleString("fr-FR")}` : "Le coefficient d’amplitude n’est pas renseigné pour ce parcours"} ; la persistance hebdomadaire est de {Math.round(current.weeklyRetention * 100)} %. La portée sélectionnée est de {Math.round(current.assumedReach * 100)} %. Ces valeurs ne sont pas des mesures d’électeurs.</span>
      <span>Couverture : {current.unavailableCount} réponse(s) indisponible(s) dans cette variante. Les trois portées comparent le même parcours ; elles ne constituent ni un intervalle de confiance ni l’ensemble des futurs possibles. Les résultats varient aussi avec les événements, les profils et les réponses du modèle.</span>
    </div>

    <div className="recorded-reach" aria-labelledby="reach-title">
      <div><p className="scenario-kicker">01 / Hypothèse de portée</p><h3 id="reach-title">Qui est exposé ?</h3><p>Choisissez une hypothèse appliquée à chaque événement ordinaire. Elle ne mesure pas l’audience réelle.</p></div>
      <div className="reach-options" role="group" aria-label="Hypothèse de portée du scénario">
        {CASES.map((item) => <button key={item.id} type="button" aria-pressed={reach === item.id} onClick={() => setReach(item.id)}><strong>{item.label}</strong><span>{item.detail}</span></button>)}
      </div>
    </div>

    <div className="recorded-path-section" aria-labelledby="recorded-path-title">
      <div className="recorded-section-heading"><div><p className="scenario-kicker">02 / Parcours fictif</p><h3 id="recorded-path-title">{current.events.length} événements sur {current.weeks.length} semaines</h3></div><p>Choisissez une semaine pour lire les événements et les parts associées. Les dates indiquent le début de la semaine, pas le jour précis de l’événement.</p></div>
      <ol className="recorded-week-grid" aria-label="Semaines du parcours fictif">
        {current.weeks.map((item) => {
          const inWeek = current.events.filter((event) => event.week === item.week);
          const missing = inWeek.filter((event) => event.status === "unavailable").length;
          return <li key={item.week}><button type="button" aria-pressed={selectedWeek === item.week} aria-label={`Semaine ${item.week + 1}, à partir du ${formatDate(item.weekStart)}, ${inWeek.length} événement${inWeek.length === 1 ? "" : "s"}${missing ? `, ${missing} réponse${missing === 1 ? "" : "s"} indisponible${missing === 1 ? "" : "s"}` : ""}`} onClick={() => setSelectedWeek(item.week)}>
            <span>S{String(item.week + 1).padStart(2, "0")}</span><strong>{inWeek.length}</strong><small>{missing ? `${missing} indisponible${missing > 1 ? "s" : ""}` : "événement(s)"}</small>
          </button></li>;
        })}
      </ol>
      <div className="recorded-events" aria-live="polite">
        <div className="recorded-events-heading"><h4>Semaine {selectedWeek + 1}</h4><span>À partir du {formatDate(week.weekStart)}</span></div>
        {events.length ? <ol>{events.map((event) => <li key={event.id}>
          <div><strong>{EVENT_LABELS[event.type] ?? "Événement de campagne"}</strong>
            {(event.actors.length > 0 || event.targets.length > 0) && <p>{event.actors.length > 0 && <>Acteur : {event.actors.map((id) => CHOICE_LABELS[id] ?? id).join(", ")}</>}{event.actors.length > 0 && event.targets.length > 0 && " · "}{event.targets.length > 0 && <>Cible : {event.targets.map((id) => CHOICE_LABELS[id] ?? id).join(", ")}</>}</p>}
            <small>Événement fictif{event.intensity ? ` · Intensité supposée : ${INTENSITY[event.intensity] ?? event.intensity}` : ""}</small>
          </div>
          <span className={`event-status event-status--${event.status}`}>{STATUS_LABELS[event.status as EventStatus]}</span>
        </li>)}</ol> : <p className="recorded-empty">Aucun événement généré cette semaine.</p>}
      </div>
    </div>

    <div className="recorded-comparison" aria-labelledby="recorded-comparison-title">
      <div className="recorded-section-heading"><div><p className="scenario-kicker">03 / Comparaison</p><h3 id="recorded-comparison-title">Face au zéro persuasion</h3></div><p>Le parcours zéro persuasion conserve les mêmes événements et les mêmes règles structurelles, sans réponse ordinaire aux événements.</p></div>
      {current.unavailableCount > 0 ? <div className="recorded-warning" role="status"><strong>{current.unavailableCount} réponses indisponibles sur ce parcours.</strong><span>Aucune réponse compatible n’a été appliquée pour ces événements. Le parcours est incomplet à partir de la semaine {(current.firstUnavailableWeek ?? 0) + 1} : les parts de la variante et les écarts ne sont pas affichés ensuite. Indisponible ne signifie pas effet nul.</span></div>
        : current.assumedReach > 0 ? <div className="recorded-assumption" role="status"><strong>{current.modelResponses ? "Réponses simulées par un modèle de langage." : "Réponses synthétiques pré-calculées."}</strong><span>Chaque événement ordinaire a reçu une réponse synthétique du panel, appliquée à la part exposée. {retentionDescription(current.weeklyRetention)} Ce ne sont pas des réactions mesurées d’électeurs.</span></div>
        : <div className="recorded-assumption" role="status"><strong>Portée supposée nulle.</strong><span>Aucune personne n’est exposée : les réponses ordinaires ne sont pas nécessaires pour ce cas. Cela ne démontre pas qu’elles seraient nulles en cas d’exposition.</span></div>}
      <p className="recorded-table-intro">Scénario fictif · semaine {selectedWeek + 1} · parts supposées des inscrits · les retraits hypothétiques utilisent une répartition proportionnelle. La plage couvre seulement les trois hypothèses de portée sur ce parcours ; ce n’est pas un intervalle de probabilité.</p>
      <div className="share-table-wrap" role="region" aria-label="Comparaison du parcours enregistré" tabIndex={0}>
        <table className="share-table recorded-table">
          <caption>Scénario fictif : point de départ et comparaison à la fin de la semaine {selectedWeek + 1}</caption>
          <thead><tr><th scope="col">Choix</th><th scope="col">Départ supposé</th><th scope="col">Zéro persuasion fictif</th><th scope="col">Variante · {Math.round(current.assumedReach * 100)} %</th><th scope="col">Écart</th><th scope="col">Plage des trois portées</th></tr></thead>
          <tbody>{choices.map((choice) => {
            const selected = selectedShares?.[choice];
            const range = CASES.map(({ id }) => (scenario.cases[id].weeks[selectedWeek].selectedShares as Record<string, number> | null)?.[choice]);
            const complete = range.every((value): value is number => typeof value === "number");
            return <tr key={choice}><th scope="row">{CHOICE_LABELS[choice] ?? choice}</th><td>{formatShare(startingShares[choice])}</td><td>{formatShare(zeroShares[choice])}</td><td>{selected === undefined ? <span aria-label="Indisponible">—</span> : formatShare(selected)}</td><td>{selected === undefined ? <span aria-label="Indisponible">—</span> : formatDelta(selected - zeroShares[choice])}</td><td>{complete ? `${formatShare(Math.min(...range))} – ${formatShare(Math.max(...range))}` : <span aria-label="Plage indisponible">—</span>}</td></tr>;
          })}</tbody>
        </table>
      </div>
      <p className="recorded-footnote">La comparaison est conditionnelle à ce seul parcours simulé. Elle ne mesure pas l’effet d’un événement sur les électeurs. Les réponses manquantes ne sont pas remplacées par zéro dans la variante affichée.</p>
    </div>
  </section>;
}
