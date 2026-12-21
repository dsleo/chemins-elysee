"use client";

import { useEffect, useState } from "react";
import { chartEvents, pollCandidates } from "../../data/chartData";
import scenario from "../../data/scenario-lab-2027.json";
import { addDays, duelKey, ensemble, frDate, groupEvents, groupFor, roundDates, weekStart, type EnsemblePath } from "./ensemble-data";

type GraphEvent = { kind: "observed"; event: { date: string; title: string; description?: string; url?: string | null } } | { kind: "simulated"; week: number; type: string; actors: string[]; targets: string[]; count?: number };
type Props = {
  path: number; activeDuel: string | null; activeWinner: string | null; activeGroup: string | null;
  onChange: (selection: { path?: number; duel: string | null; winner: string | null; group: string | null }) => void;
  onEvent: (event: GraphEvent) => void;
};
const names: Record<string, string> = { bardella: "Jordan Bardella", ...Object.fromEntries(pollCandidates.map(candidate => [candidate.id, candidate.name])) };
const name = (id: string) => names[id] ?? id;
const who = (ids: string[]) => ids.length > 3 ? `${ids.length} candidats` : ids.map(name).join(", ");
const short = (id: string) => pollCandidates.find(candidate => candidate.id === id)?.short ?? (id === "bardella" ? "Bardella" : id);
const labels: Record<string, string> = { ticket_replacement: "Changement de candidat", "context:security": "Contexte de sécurité", "context:institutional": "Contexte institutionnel", "context:justice": "Contexte judiciaire", "context:social": "Contexte social", "context:economy": "Contexte économique", withdrawal_with_endorsement: "Retrait avec soutien", withdrawal: "Retrait", campaign_interview: "Entretien de campagne", campaign_visit: "Déplacement de campagne", agreement_ratified: "Accord politique", judicial_matter_opened: "Affaire judiciaire", investigation_opened: "Ouverture d’enquête", decision_issued: "Décision judiciaire", charge_issued: "Mise en examen", appeal_filed: "Appel", endorsement: "Soutien politique", proposal: "Proposition", statement: "Déclaration", debate: "Débat" };
const eventName = (type: string) => labels[type] ?? type.replaceAll("_", " ");
const pct = (n: number) => `${(n + 1e-10).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const count = (n: number) => n.toLocaleString("fr-FR");
const weekDate = (week: number) => frDate(weekStart(week));
const gapDays = (Date.parse(roundDates.second) - Date.parse(roundDates.first)) / 864e5;
// Between-round shocks sit at even steps (same fraction as their row on the canvas); dates are indicative.
const shockDate = (i: number) => frDate(addDays(roundDates.first, Math.round(gapDays * (i + 1) / 4)));
const curve = (points: [number, number][]) => points.map(([x, y], i) => i ? `C ${points[i - 1][0]} ${(points[i - 1][1] + y) / 2}, ${x} ${(points[i - 1][1] + y) / 2}, ${x} ${y}` : `M ${x} ${y}`).join(" ");
const pastIds = ["google-10077", "retained-teddy-riner-2026-11-09", "google-129566"];
const pastEvents = pastIds.map(id => chartEvents.find(event => event.id === id)).filter(event => event != null);
const topColumns = <T,>(all: T[], selected: T | undefined, limit: number, key: (value: T) => string) => {
  const top = all.slice(0, limit);
  return selected && !top.some(item => key(item) === key(selected)) ? [...top.slice(0, limit - 1), selected] : top;
};
const groupMatch = (sample: EnsemblePath, duel: string | null, winner: string | null, group: string | null) =>
  (!duel || duelKey(sample.runoff.finalists) === duel) && (!winner || sample.runoff.winner === winner) && (!group || groupFor(sample) === group);

export function TwoRoundGraph({ path, activeDuel, activeWinner, activeGroup, onChange, onEvent }: Props) {
  const [detail, setDetail] = useState<"duel" | "winner" | null>(null);
  const [shock, setShock] = useState<string | null>(null);
  const [selectionKind, setSelectionKind] = useState<"duel" | "winner" | null>(null);
  const [showAll, setShowAll] = useState<"duels" | "winners" | null>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 700px)");
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!activeDuel && !activeWinner) { setDetail(null); setSelectionKind(null); }
  }, [activeDuel, activeWinner]);
  const example = ensemble.paths[path];
  const total = ensemble.provenance.paths;
  const selectedDuel = ensemble.duels.find(duel => duel.key === activeDuel);
  const selectedWinner = ensemble.winners.find(winner => winner.candidate === activeWinner);
  const visibleDuels = topColumns(ensemble.duels, selectedDuel, 5, duel => duel.key);
  const pinnedWinners = [...new Set([...(selectedDuel?.candidates ?? []), ...(selectedWinner ? [selectedWinner.candidate] : [])])].map(id => ensemble.winners.find(winner => winner.candidate === id) ?? {candidate:id, count:0});
  const visibleWinners = [...ensemble.winners.filter(winner => !pinnedWinners.some(pinned => pinned.candidate === winner.candidate)).slice(0, Math.max(0, 5 - pinnedWinners.length)), ...pinnedWinners].sort((a,b) => b.count-a.count || a.candidate.localeCompare(b.candidate));
  const duelRemainder = ensemble.duels.filter(duel => !visibleDuels.includes(duel));
  const winnerRemainder = ensemble.winners.filter(winner => !visibleWinners.includes(winner));
  const duelSlots = visibleDuels.length + Number(duelRemainder.length > 0);
  const winnerSlots = visibleWinners.length + Number(winnerRemainder.length > 0);
  // Phones drop the date gutter so each outcome column is wide enough for a candidate name (viewBox units, 1000 = full width).
  const left = narrow ? 30 : 215;
  const span = 960 - left;
  const center = (i: number, n: number) => left + span * (i + .5) / n;
  const weekCount = example.weeks.length;
  const rows = groupEvents(example.events);
  const half = (weekCount - 1) / 2;
  const duelX = (key: string) => center(Math.max(0, visibleDuels.findIndex(duel => duel.key === key) < 0 ? visibleDuels.length : visibleDuels.findIndex(duel => duel.key === key)), duelSlots);
  const winnerX = (key: string) => center(Math.max(0, visibleWinners.findIndex(winner => winner.candidate === key) < 0 ? visibleWinners.length : visibleWinners.findIndex(winner => winner.candidate === key)), winnerSlots);
  const weekHeights = Array.from({ length: weekCount },(_, week) => Math.max(100, rows.filter(event => event.week === week).length * 34 + 36));
  const offset = (week: number) => weekHeights.slice(0, week).reduce((sum, height) => sum + height, 0);
  const nowY = 280;
  const firstY = nowY + weekHeights.reduce((sum, height) => sum + height, 0) + 35;
  const interY = firstY + 165;
  const secondY = interY + 390;
  const height = secondY + 165;
  const maxShare = Math.max(.32, Math.ceil(Math.max(...ensemble.paths.flatMap(run => run.weeks.map(week => week.shares["le-pen"]))) * 10) / 10);
  const shareX = (value: number) => left + Math.max(0, Math.min(1, value / maxShare)) * span;
  const columnsBox = { left: `${left / 10}%`, width: `${span / 10}%` };
  const selected = Boolean(activeDuel || activeWinner || activeGroup);
  const currentGroup = ensemble.pathGroups.find(group => group.key === groupFor(example));

  function selectDuel(key: string) {
    const index = ensemble.paths.findIndex(sample => duelKey(sample.runoff.finalists) === key);
    onChange({ duel: key, winner: null, group: null, ...(index >= 0 ? {path: index} : {}) });
    setSelectionKind("duel"); setDetail("duel"); setShowAll(null); setShock(null);
  }
  function selectWinner(id: string) {
    const duel = selectedDuel?.key ?? null;
    const index = ensemble.paths.findIndex(sample => sample.runoff.winner === id && (!duel || duelKey(sample.runoff.finalists) === duel));
    onChange({ duel, winner: id, group: null, ...(index >= 0 ? {path: index} : {}) });
    setSelectionKind("winner"); setDetail("winner"); setShowAll(null); setShock(null);
  }
  function selectGroup(key: string) {
    const group = ensemble.pathGroups.find(item => item.key === key);
    if (!group) return;
    const index = ensemble.paths.findIndex(sample => sample.seed === group.exampleSeed);
    onChange({ duel: group.duel, winner: group.winner, group: key, ...(index >= 0 ? {path: index} : {}) });
    setSelectionKind("duel"); setDetail("duel");
  }
  function clearSelection() { onChange({duel: null, winner: null, group: null}); setSelectionKind(null); setDetail(null); setShock(null); setShowAll(null); }
  function openEvent(event: GraphEvent) { setDetail(null); setShock(null); onEvent(event); }
  const showDuel = selectedDuel ?? ensemble.duels.find(duel => duel.key === duelKey(example.runoff.finalists));
  const showWinner = selectedWinner ?? ensemble.winners.find(winner => winner.candidate === example.runoff.winner);
  const routeGroups = topColumns(ensemble.pathGroups.filter(group => group.duel === showDuel?.key), currentGroup?.duel === showDuel?.key ? currentGroup : undefined, 5, group => group.key);
  const baseline = ensemble.baselineShares;
  const exampleTop = example.runoff.finalists.map(id => [id, example.firstRound[id] ?? 0] as const);
  const beforePoints = (sample: EnsemblePath): [number, number][] => {
    const dx = duelX(duelKey(sample.runoff.finalists));
    const points: [number, number][] = [[shareX(baseline["le-pen"]), nowY]];
    sample.weeks.forEach(week => { const t = Math.max(0, (week.week - half) / half); points.push([shareX(week.shares["le-pen"]) * (1 - t) + dx * t, nowY + offset(week.week) + weekHeights[week.week] - 12]); });
    points.push([dx, firstY]);
    return points;
  };

  return <section className="continuous-stage" aria-label="Graphe des scénarios jusqu’au second tour">
    <div className="continuous-sticky"><span>Faites défiler pour avancer dans le temps ↓</span></div>
    <div className="continuous-canvas" style={{height}}>
      <svg className="continuous-svg" viewBox={`0 0 1000 ${height}`} preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="continuous-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="var(--rule)" strokeWidth="1" /></pattern></defs><rect x={left - 20} y={nowY} width={985 - left} height={secondY-nowY} fill="url(#continuous-hatch)" opacity=".26" />
        <path className="past-spine" d={`M 590 20 L 590 ${nowY}`} />
        {ensemble.paths.map(sample => {
          const dx = duelX(duelKey(sample.runoff.finalists));
          const wx = winnerX(sample.runoff.winner);
          const match = groupMatch(sample, activeDuel, activeWinner, activeGroup);
          const cls = `continuous-path ${selected ? (match ? "is-match" : "is-dim") : ""} ${sample.seed === example.seed ? "is-example" : ""}`;
          const before = beforePoints(sample);
          let shift = 0;
          const after: [number, number][] = [[dx, interY]];
          sample.runoff.shocks.forEach((shock, i) => { shift += shock.logOddsShift; const t = (i + 1) / 4; after.push([dx * (1-t) + wx*t + Math.max(-35, Math.min(35, shift*35)), interY + t*(secondY-interY)]); });
          after.push([wx,secondY]);
          return <g key={sample.seed}><path d={curve(before)} className={cls}/><path d={`M ${dx} ${firstY} L ${dx} ${interY}`} className={cls}/><path d={curve(after)} className={cls}/></g>;
        })}
        {selectedDuel && routeGroups.map(group => { const sample = ensemble.paths.find(item => item.seed === group.exampleSeed); return sample && sample.seed !== example.seed ? <path key={group.key} d={curve(beforePoints(sample))} className="alternative-route" /> : null; })}
        <path d={curve(beforePoints(example))} className="continuous-path is-example" />
        {example.weeks.filter(week => example.events.some(event => event.week === week.week)).map(week => { const point = beforePoints(example)[week.week + 1]; return point ? <rect key={week.week} x={point[0]-4} y={point[1]-4} width="8" height="8" className="example-marker" /> : null; })}
      </svg>
      <p className="past-caption">FAITS OBSERVÉS · SANS CONDITIONNEMENT DES SIMULATIONS</p>
      {pastEvents.map((event,i) => <button key={event.id} type="button" className="continuous-event observed" style={{top: 65+i*58}} onClick={() => openEvent({kind:"observed", event: {date:event.isoDate, title:event.id === "retained-teddy-riner-2026-11-09" ? event.summary : event.title, description:event.summaryKind === "source" ? event.summary : undefined, url:event.sourceUrl}})}><span className="event-date">{event.shortDate}</span><span className="event-symbol"/><span className="event-title">{event.id === "retained-teddy-riner-2026-11-09" ? event.summary : event.title}</span><span className="event-tag">RÉEL</span></button>)}
      <div className="continuous-rule" style={{top: nowY}}><span>POINT DE DÉPART · {frDate(ensemble.provenance.start, "short", true).toUpperCase()}</span><small>observé au-dessus · simulé en dessous</small></div>
      {Array.from({length:weekCount},(_,week) => { const events = rows.filter(event => event.week === week); return events.map((event,i) => <button key={`${week}-${i}`} type="button" className="continuous-event simulated" style={{top: nowY + offset(week) + 28 + i * 34}} onClick={() => openEvent({kind:"simulated", ...event})}><span className="event-date">{i === 0 ? weekDate(week) : ""}</span><span className="event-symbol"/><span className="event-title">{eventName(event.type)}{event.count > 1 && <span className="event-count">×{event.count}</span>}{event.actors.length > 0 && <small> · {who(event.actors)}</small>}</span><span className="event-tag">FICTIF</span></button>); })}
      <div id="premier-tour" className="continuous-rule" style={{top:firstY}}><span>PREMIER TOUR · {frDate(roundDates.first, "long", true).toUpperCase()}</span><small>duels simulés · fréquence sur {count(total)} tirages</small></div>
      <div className="outcome-columns" style={{top:firstY+15, ...columnsBox, gridTemplateColumns:`repeat(${duelSlots}, minmax(0, 1fr))`}} role="group" aria-label="Choisir un duel du premier tour">{visibleDuels.map(duel => <button key={duel.key} type="button" aria-pressed={activeDuel === duel.key} onClick={() => selectDuel(duel.key)}><strong>{short(duel.candidates[0])}</strong><span>– {short(duel.candidates[1])}</span><b>{pct(duel.count / total * 100)}</b></button>)}{duelRemainder.length > 0 && <button type="button" onClick={() => {setShowAll("duels"); setDetail(null); setShock(null);}}><strong>Autres</strong><span>{duelRemainder.length} duels</span><b>{pct(duelRemainder.reduce((n,d) => n+d.count,0) / total * 100)}</b></button>}</div>
      <div className="between-caption" style={{top:interY-24}}>ENTRE LES DEUX TOURS · exemple {example.seed} · dates indicatives</div>
      {example.runoff.shocks.map((shock, i) => <button type="button" key={shock.id} className="continuous-event simulated runoff-row" style={{top:interY + (i+1) * (secondY-interY)/4}} onClick={() => {setDetail(null); setShowAll(null); setShock(shock.id);}}><span className="event-date">{shockDate(i)}</span><span className="event-symbol"/><span className="event-title">{shock.title}</span><span className="event-tag">FICTIF</span></button>)}
      <div id="second-tour" className="continuous-rule" style={{top:secondY}}><span>SECOND TOUR · {frDate(roundDates.second, "long", true).toUpperCase()}</span><small>{selectedDuel ? "victoire conditionnelle au duel" : "fréquence des vainqueurs"}</small></div>
      <div className="outcome-columns winners" style={{top:secondY+14, ...columnsBox, gridTemplateColumns:`repeat(${winnerSlots}, minmax(0, 1fr))`}} role="group" aria-label="Choisir un vainqueur du second tour">{visibleWinners.map(winner => {const n = selectedDuel ? (selectedDuel.wins[winner.candidate] ?? 0) : winner.count; const denominator = selectedDuel ? selectedDuel.count : total; return <button key={winner.candidate} type="button" aria-pressed={activeWinner === winner.candidate} disabled={n === 0} onClick={() => selectWinner(winner.candidate)}><strong>{short(winner.candidate)}</strong><b>{pct(n / denominator * 100)}</b></button>;})}{winnerRemainder.length > 0 && <button type="button" onClick={() => {setShowAll("winners"); setDetail(null); setShock(null);}}><strong>Autres</strong><span>{winnerRemainder.length} candidats</span><b>{pct(winnerRemainder.reduce((n,w) => n+(selectedDuel ? (selectedDuel.wins[w.candidate] ?? 0) : w.count),0) / (selectedDuel ? selectedDuel.count : total) * 100)}</b></button>}</div>
    </div>
    <p className="continuous-note">Les {count(ensemble.paths.length)} lignes sont des exemples sélectionnés dans {count(total)} tirages ; leur épaisseur n’est pas une probabilité. Les carrés marquent les semaines avec au moins un événement de l’exemple. Les pourcentages utilisent tous les tirages. Les dates des tours sont celles du scénario ; les événements entre les tours sont fictifs et leurs dates indicatives. La disposition horizontale conduit aux duels et aux vainqueurs : ce n’est pas une échelle de score.</p>
    {shock && <section className="event-sheet" aria-label="Détail de l’événement fictif"><div className="sheet-header"><div><p className="possibility-kicker">ENTRE LES DEUX TOURS · FICTIF</p><h2>{example.runoff.shocks.find(item => item.id === shock)?.title}</h2></div><button className="sheet-close" type="button" onClick={() => setShock(null)} aria-label="Fermer le détail">×</button></div><p>Choc hypothétique de l’exemple {example.seed}, appliqué aux transferts des électeurs des candidats éliminés. Il ne décrit pas un événement réel.</p></section>}
    {showAll && <section className="choice-sheet" aria-label={showAll === "duels" ? "Tous les duels" : "Tous les vainqueurs"}><div className="sheet-header"><h2>{showAll === "duels" ? "Tous les duels simulés" : "Tous les vainqueurs simulés"}</h2><button className="sheet-close" type="button" onClick={() => setShowAll(null)} aria-label="Fermer">×</button></div><div className="choice-list">{showAll === "duels" ? ensemble.duels.map(duel => <button type="button" key={duel.key} onClick={() => selectDuel(duel.key)}><span>{duel.candidates.map(name).join(" – ")}</span><b>{pct(duel.count / total * 100)}</b></button>) : ensemble.winners.map(winner => { const n = selectedDuel ? (selectedDuel.wins[winner.candidate] ?? 0) : winner.count; return <button type="button" key={winner.candidate} disabled={n === 0} onClick={() => selectWinner(winner.candidate)}><span>{name(winner.candidate)}</span><b>{pct(n / (selectedDuel ? selectedDuel.count : total) * 100)}</b></button>; })}</div></section>}
    {detail && <section className="route-sheet" aria-label={detail === "duel" ? "Détail du duel" : "Détail du vainqueur"}><div className="sheet-header"><div><p className="possibility-kicker">{detail === "duel" && showDuel ? `DUEL · ${pct(showDuel.count / total * 100)} DES TIRAGES` : showWinner ? `VAINQUEUR · ${selectedDuel ? `${pct((selectedDuel.wins[showWinner.candidate] ?? 0) / selectedDuel.count * 100)} SI CE DUEL A LIEU` : `${pct(showWinner.count / total * 100)} DES TIRAGES`}` : "SÉLECTION"}</p><h2>{detail === "duel" ? showDuel?.candidates.map(name).join(" – ") : `${name(showWinner?.candidate ?? "")} l’emporte`}</h2></div><button className="sheet-close" type="button" onClick={() => setDetail(null)} aria-label="Fermer le détail">×</button></div>
      {detail === "duel" && showDuel ? <><div className="route-tabs" role="group" aria-label="Familles de parcours vers ce duel">{routeGroups.map((group,i) => <button type="button" key={group.key} aria-pressed={(activeGroup ?? currentGroup?.key) === group.key} onClick={() => selectGroup(group.key)}>Route {i+1} · {pct(group.count / total * 100)}<small>{short(group.winner)} élu · {group.withdrawal ? "retrait" : "sans retrait"}</small></button>)}</div><p className="route-explanation">Une route regroupe les tirages avec le même duel, vainqueur et statut de retrait ; ce n’est pas une séquence exacte. Les pointillés représentent des exemples des autres routes. {currentGroup && currentGroup.duel === showDuel.key && <>Cette famille représente <strong>{pct(currentGroup.count / showDuel.count * 100)}</strong> des tirages menant au duel.</>}</p><div className="route-detail-grid"><div><h3>Premier tour · exemple {example.seed}</h3><div className="route-candidates">{exampleTop.map(([id,value]) => <div key={id}><strong>{name(id)}</strong><b>{pct(value*100)}</b><small>part simulée des inscrits</small><span className="baseline-share">Référence supposée : {pct((baseline[id] ?? 0)*100)} des inscrits</span></div>)}</div><h3>Événements de cet exemple</h3><ol className="route-events">{rows.map((event,i) => <li key={`${event.week}-${i}`}><time dateTime={weekStart(event.week)} title="Début de la semaine">{i > 0 && rows[i - 1].week === event.week ? "" : weekDate(event.week)}</time><span><b>{eventName(event.type)}</b>{event.count > 1 && <span className="event-count">×{event.count}</span>}{event.actors.length > 0 && ` · ${who(event.actors)}`}</span></li>)}</ol>{rows.length < example.events.length && <p className="route-explanation">×N : N occurrences distinctes du même type tirées la même semaine. Les dates sont des débuts de semaine, pas des jours précis.</p>}</div><div><h3>Si ce duel a lieu</h3>{showDuel.candidates.map(id => <div key={id} className="route-bar"><div><span>{name(id)}</span><b>{pct((showDuel.wins[id] ?? 0) / showDuel.count * 100)}</b></div><i><em style={{width:`${(showDuel.wins[id] ?? 0) / showDuel.count * 100}%`}}/></i><small>{count(showDuel.wins[id] ?? 0)} / {count(showDuel.count)} tirages</small></div>)}<p>Hypothèses illustratives, non calibrées. Un résultat absent de l’échantillon n’est pas démontré impossible.</p><h3>Second tour · exemple {example.seed}</h3><div className="route-candidates runoff-candidates">{example.runoff.finalists.map(id => <div key={id}><strong>{name(id)} {example.runoff.winner === id && <small> · VAINQUEUR</small>}</strong><b>{pct((example.runoff.shares[id] ?? 0)*100)}</b><small>des suffrages exprimés simulés</small></div>)}</div>{example.runoff.shocks.map(shock => <p key={shock.id}><strong>{shock.title}</strong> · {Math.abs(shock.logOddsShift) < .005 ? "choc proche de zéro" : `choc fictif favorable à ${name(example.runoff.finalists[shock.logOddsShift > 0 ? 0 : 1])}`}</p>)}</div></div></> : showWinner && <><p className="route-explanation">{selectedDuel ? `Sélection : ${selectedDuel.candidates.map(name).join(" – ")}, puis victoire de ${name(showWinner.candidate)}. Les autres duels ci-dessous concernent ses victoires tous scénarios confondus.` : `Part des ${count(showWinner.count)} victoires simulées de ${name(showWinner.candidate)} passant par chaque duel.`}</p><div className="choice-list">{ensemble.duels.filter(duel => (duel.wins[showWinner.candidate] ?? 0) > 0).sort((a,b) => (b.wins[showWinner.candidate] ?? 0) - (a.wins[showWinner.candidate] ?? 0)).map(duel => <button type="button" key={duel.key} onClick={() => selectDuel(duel.key)}><span>{duel.candidates.map(name).join(" – ")}</span><b>{pct((duel.wins[showWinner.candidate] ?? 0) / showWinner.count * 100)}</b></button>)}</div></>}
    </section>}
    {!detail && selectionKind && (activeDuel || activeWinner) && <div className="selection-pill"><span>{activeDuel ? `Duel · ${showDuel?.candidates.map(short).join(" – ")}${activeWinner ? ` → ${short(activeWinner)}` : ""}` : `Vainqueur · ${short(activeWinner!)}`}</span><button type="button" onClick={() => setDetail(selectionKind)} aria-label="Ouvrir le détail">+</button><button type="button" onClick={clearSelection} aria-label="Effacer la sélection">×</button></div>}
  </section>;
}
