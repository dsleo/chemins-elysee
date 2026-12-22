"use client";

import { Fragment, useState } from "react";
import history from "../../data/scenario-history.json";
import historicalResults from "../../data/scenario-election-results.json";
import { pollCandidates } from "../../data/chartData";
import { ElectionRounds } from "./ElectionRounds";
import { TwoRoundGraph } from "./TwoRoundGraph";
import { ensemble, frDate, groupFor, weekStart, pollsAsOf, type SimulatedEvent } from "./ensemble-data";
import "./possibility-graph.css";

type Year = 2017 | 2022 | 2027;
type HistoricalEvent = { date: string; title: string; description?: string; url?: string | null };
type Selection = { kind: "observed"; event: HistoricalEvent } | (SimulatedEvent & { kind: "simulated"; count?: number }) | { kind: "counterfactual"; target: string };
const types: Record<string, string> = {
  ticket_replacement: "Changement de candidat",
  "context:security": "Contexte de sécurité", "context:institutional": "Contexte institutionnel", "context:justice": "Contexte judiciaire", "context:social": "Contexte social", "context:economy": "Contexte économique", withdrawal_with_endorsement: "Retrait avec soutien", withdrawal: "Retrait", campaign_interview: "Entretien de campagne", campaign_visit: "Déplacement de campagne", agreement_ratified: "Accord politique", judicial_matter_opened: "Affaire judiciaire", investigation_opened: "Ouverture d’enquête", decision_issued: "Décision judiciaire", endorsement: "Soutien politique", proposal: "Proposition", statement: "Déclaration", debate: "Débat", candidacy: "Candidature", non_candidacy: "Non-candidature", primary_candidacy: "Candidature à une primaire", primary_result: "Résultat d’une primaire", charge_filed: "Mise en examen", charge_issued: "Mise en examen", appeal_filed: "Appel", case_closed: "Affaire close",
};
const names: Record<string, string> = { bardella: "Jordan Bardella", ...Object.fromEntries(pollCandidates.map(c => [c.id, c.name])) };
const variants = ["Parcours de référence", "Retrait fictif → Mélenchon", "Retrait fictif → abstention"];
const formatDate = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shortDate = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const pct = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} %`;
const points = (value: number) => `${value > 0 ? "+" : "−"}${Math.abs(value * 100).toLocaleString("fr-FR", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} pt`;
const choice = (id: string) => id === "abstention" ? "Abstention" : person(id);
const title = (type: string) => types[type] ?? type.replaceAll("_", " ");
const person = (id: string) => names[id] ?? id;
const curve = (points: [number, number][]) => points.map(([x, y], i) => i === 0 ? `M ${x} ${y}` : `C ${points[i - 1][0]} ${(points[i - 1][1] + y) / 2}, ${x} ${(points[i - 1][1] + y) / 2}, ${x} ${y}`).join(" ");
const scaledShareX = (value: number, max: number) => 265 + Math.max(0, Math.min(1, value / max)) * 620;

export function PossibilityGraph() {
  const [year, setYear] = useState<Year>(2027);
  const [path, setPath] = useState(0);
  const [activeDuel, setActiveDuel] = useState<string | null>(null);
  const [activeWinner, setActiveWinner] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [showSheet, setShowSheet] = useState(false);
  const changeYear = (next: Year) => { setYear(next); setPath(0); setActiveDuel(null); setActiveWinner(null); setActiveGroup(null); setSelection(null); setShowSheet(false); };
  const selectEvent = (item: Selection) => { setSelection(item); setShowSheet(true); };
  const historical: HistoricalEvent[] = year === 2017 ? history.events2017 : history.events2022;
  const axisMax = .32;
  const shareX = (value: number) => scaledShareX(value, axisMax);
  const selected2027 = ensemble.paths[Math.min(path, ensemble.paths.length - 1)];
  const selectedFamily = ensemble.pathGroups.find(group => group.key === groupFor(selected2027));
  const timelineHeight = year === 2017 ? 20 * 85 + 160 : historical.length * 38 + 220;
  const graphHeight = timelineHeight + 470;
  const startY = 76;
  const endY = timelineHeight - 90;
  const historicalFirstY = endY + 90;
  const historicalSecondY = historicalFirstY + 270;
  const actual = year === 2017 ? historicalResults["2017"].results : historicalResults["2022"].results;
  const actualFirst = Object.entries(actual.premier_tour).sort((a,b) => b[1] - a[1]).slice(0,2);
  const actualSecond = Object.entries(actual.second_tour).sort((a,b) => b[1] - a[1]);
  const observedPositions = historical.map((event, i) => {
    if (year === 2022) return startY + i * 38 + (event.date > "2022-03-20" ? 38 : 0);
    return startY + (Date.parse(event.date) - Date.parse("2016-12-04")) / (Date.parse("2017-04-22") - Date.parse("2016-12-04")) * (endY - startY);
  });
  // Keep the 2017 labels readable when several recorded events fall close together.
  for (let i = 1; i < observedPositions.length; i++) observedPositions[i] = Math.max(observedPositions[i], observedPositions[i - 1] + 42);
  const traceY = (event: { date: string; title: string }) => {
    const exact = historical.findIndex(h => h.date === event.date && h.title === event.title);
    if (exact >= 0) return observedPositions[exact];
    const sameDay = historical.findIndex(h => h.date === event.date);
    if (sameDay >= 0) return observedPositions[sameDay];
    const next = historical.findIndex(h => h.date > event.date);
    if (next <= 0) return next === 0 ? observedPositions[0] : observedPositions[observedPositions.length - 1];
    const fraction = (Date.parse(event.date) - Date.parse(historical[next - 1].date)) / (Date.parse(historical[next].date) - Date.parse(historical[next - 1].date));
    return observedPositions[next - 1] + fraction * (observedPositions[next] - observedPositions[next - 1]);
  };
  const pathCount = year === 2022 ? 3 : year === 2017 ? history.paths2017.length : ensemble.paths.length;
  const label = (index: number) => year === 2022 ? variants[index] : `Parcours ${index + 1} · graine ${year === 2017 ? history.paths2017[index].seed : ensemble.paths[index].seed}`;
  const paths = year === 2017 ? history.paths2017.map(run => { let count = 0; return curve([[265, startY - 30], ...run.weeks.map(w => { count += w.types.length; return [265 + Math.min(count / 85, 1) * 620, startY + (w.week + 1) / 20 * (endY - startY)] as [number, number]; })]); })
    : history.runs2022.map(run => curve(run.trace.map(e => [shareX(e.shares["marine-le-pen"] / 100), traceY(e)] as [number, number])));
  const last = history.runs2022[Math.min(path, 2)].trace.at(-1);

  return <main id="contenu" className="possibility">
    <header className="possibility-intro"><p className="possibility-kicker">Laboratoire de trajectoires / Présidentielle française</p><h1>Les chemins de l’Élysée</h1><p>Explorez les parcours simulés d’une campagne et retrouvez les événements observés des élections passées. Chaque ligne représente un parcours enregistré.</p></header>
    <div className="possibility-controls"><div><span className="possibility-label">Élection</span><div className="year-switch" role="group" aria-label="Choisir une élection">{([2027, 2022, 2017] as Year[]).map(y => <button type="button" aria-pressed={year === y} key={y} onClick={() => changeYear(y)}>{y}</button>)}</div></div><label className="path-selector"><span className="possibility-label">Parcours mis en évidence</span><select value={path} onChange={e => { setPath(Number(e.target.value)); setActiveDuel(null); setActiveWinner(null); setActiveGroup(null); setSelection(null); setShowSheet(false); }}>{Array.from({ length: pathCount }, (_, i) => <option value={i} key={i}>{label(i)}</option>)}</select></label></div>
    <div className="possibility-legend"><span><i className="legend-line" /> Parcours enregistré</span><span><i className="legend-active" /> Parcours sélectionné</span><span><i className="legend-observed" /> Événement observé</span><span><i className="legend-diamond" /> Événement simulé</span></div>
    <div className="graph-explainer">{year === 2027 ? `${pathCount} trajectoires exemples parmi ${ensemble.provenance.paths.toLocaleString("fr-FR")} tirages fictifs. Moyenne de sondages arrêtée au ${frDate(pollsAsOf, "long", true)} ; simulation à partir du ${frDate(ensemble.provenance.start, "long", true)}. Les lignes convergent vers les duels puis vers les vainqueurs. Cliquez sur un duel, un vainqueur ou un événement pour explorer les parcours.` : year === 2017 ? "20 parcours expérimentaux à acteurs fictifs. Position horizontale : nombre cumulé d’événements générés. Les événements réels sont repérés en orange." : "Trois variantes rétrospectives. Position horizontale : part simulée de Marine Le Pen parmi les choix exprimés. Les événements observés sont repérés en orange ; les lignes sont espacées par événement, pas proportionnellement au temps."}</div>
    {year === 2027 && selectedFamily && <p className="path-frequency"><strong>Famille de la trajectoire : {((selectedFamily.count / ensemble.provenance.paths) * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} %</strong> · {selectedFamily.count.toLocaleString("fr-FR")} / {ensemble.provenance.paths.toLocaleString("fr-FR")} tirages partagent le même duel, vainqueur et statut de retrait.</p>}
    {year === 2027 && <nav className="rounds-navigation" aria-label="Accéder aux résultats"><a href="#premier-tour">Premier tour ↓</a><a href="#second-tour">Second tour ↓</a></nav>}
    {year !== 2027 && <a className="rounds-jump" href="#resultats">Voir le premier et le second tour ↓</a>}
    {year === 2027 ? <TwoRoundGraph path={path} activeDuel={activeDuel} activeWinner={activeWinner} activeGroup={activeGroup} onEvent={selectEvent} onChange={next => { setActiveDuel(next.duel); setActiveWinner(next.winner); setActiveGroup(next.group); if (next.path !== undefined) setPath(next.path); setSelection(null); setShowSheet(false); }} /> : <section id="graphe" className="graph-stage" aria-label={`Graphe chronologique des trajectoires pour ${year}`}>
      <div className="graph-sticky"><span>Faites défiler pour avancer dans le temps ↓</span></div>
      <div className="graph-canvas" style={{ height: graphHeight }}>
        <svg className="graph-svg" viewBox={`0 0 1000 ${graphHeight}`} preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="graph-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="var(--rule)" strokeWidth="1" /></pattern></defs><rect x="220" y={startY-20} width="730" height={endY-startY+30} fill="url(#graph-hatch)" opacity=".26" />{[0,1,2,3].map(i => <line key={i} x1={265+i*206.7} x2={265+i*206.7} y1={startY-20} y2={endY+10} className="graph-guide" />)}{paths.map((d,i) => <path key={i} d={d} className={`graph-flow ${i === path ? "is-active" : ""}`} />)}<line x1="245" x2="245" y1={startY-20} y2={endY+10} className="observed-spine" /><path d={`M 245 ${endY+10} C 245 ${endY+50}, 500 ${historicalFirstY-40}, 500 ${historicalFirstY} L 500 ${historicalSecondY}`} className="historical-outcome-route" /></svg>
        <div className="graph-rule graph-rule-start" style={{ top: startY - 30 }}><span>{`CAMPAGNE ${year} · ÉVÉNEMENTS OBSERVÉS`}</span></div>
        {historical.map((event, i) => <Fragment key={`${event.date}-${i}`}><button type="button" className={`graph-event observed ${selection?.kind === "observed" && selection.event === event ? "is-selected" : ""}`} style={{top: observedPositions[i]}} onClick={() => selectEvent({kind: "observed", event})}><span className="event-date">{shortDate(event.date)}</span><span className="event-symbol" /><span className="event-title">{event.title}</span><span className="event-tag">RÉEL</span></button>{year === 2022 && path > 0 && event.date === "2022-03-20" && <button type="button" className={`graph-event simulated ${selection?.kind === "counterfactual" ? "is-selected" : ""}`} style={{top: observedPositions[i] + 38}} onClick={() => selectEvent({kind: "counterfactual", target: path === 1 ? "Jean-Luc Mélenchon" : "l’abstention"})}><span className="event-date">20 MARS</span><span className="event-symbol" /><span className="event-title">Retrait fictif de Yannick Jadot → {path === 1 ? "Mélenchon" : "abstention"}</span><span className="event-tag">FICTIF</span></button>}</Fragment>)}
        <div className="graph-rule graph-rule-end" style={{top: endY+18}}><span>FIN DE LA PÉRIODE ÉTUDIÉE</span></div>
        <div className="graph-axis" style={{top: endY+42}}><span>{year === 2017 ? "0 événement" : "0 %"}</span><span>{year === 2017 ? "événements cumulés →" : "part simulée de Marine Le Pen →"}</span><span>{year === 2017 ? "85 événements" : `${Math.round(axisMax * 100)} %`}</span></div>
        <div className="continuous-rule" style={{top:historicalFirstY}}><span>PREMIER TOUR · {formatDate(actual.date_premier_tour).toUpperCase()}</span><small>résultats observés · suffrages exprimés</small></div>
        <div className="historical-outcome-label first" style={{top:historicalFirstY+20}}><span>DUEL OBSERVÉ</span>{actualFirst.map(([candidate,value]) => <strong key={candidate}>{candidate} · {value.toLocaleString("fr-FR", {minimumFractionDigits:2,maximumFractionDigits:2})} %</strong>)}<a href="#resultats">Voir tous les résultats et les duels envisagés ↓</a></div>
        <div className="historical-between" style={{top:historicalFirstY+180}}>ENTRE LES DEUX TOURS · parcours observé</div>
        <div className="continuous-rule" style={{top:historicalSecondY}}><span>SECOND TOUR · {formatDate(actual.date_second_tour).toUpperCase()}</span><small>résultats observés · suffrages exprimés</small></div>
        <div className="historical-outcome-label second" style={{top:historicalSecondY+20}}>{actualSecond.map(([candidate,value],i) => <strong key={candidate}>{candidate} · {value.toLocaleString("fr-FR", {minimumFractionDigits:2,maximumFractionDigits:2})} % {i===0 && <small>ÉLU</small>}</strong>)}</div>
      </div>
    </section>}
    {year === 2027 ? <details className="all-results"><summary>Voir toutes les fréquences et les hypothèses détaillées</summary><ElectionRounds key={year} year={year} path={path} activeDuel={activeDuel} activeWinner={activeWinner} activeGroup={activeGroup} onDuelChange={key => { setActiveDuel(key); setActiveGroup(null); }} onWinnerChange={winner => { setActiveWinner(winner); setActiveGroup(null); }} onGroupChange={setActiveGroup} onPathChange={setPath} /></details> : <div id="resultats"><ElectionRounds key={year} year={year} path={path} activeDuel={activeDuel} activeWinner={activeWinner} activeGroup={activeGroup} onDuelChange={key => { setActiveDuel(key); setActiveGroup(null); }} onWinnerChange={winner => { setActiveWinner(winner); setActiveGroup(null); }} onGroupChange={setActiveGroup} onPathChange={setPath} /></div>}
    {year === 2027 && <section className="lineups" aria-labelledby="lineups-title">
      <h2 id="lineups-title">Selon les candidatures</h2>
      <p>Qui sera sur le bulletin n’est pas connu. Chaque ligne reprend les sondages testant exactement ces candidats parmi Attal, Philippe, Retailleau et Lisnard. Nous donnons le même poids à chaque configuration : c’est un choix, pas une estimation.</p>
      <table>
        <thead><tr><th scope="col">Parmi ces quatre, sont candidats</th><th scope="col">Duel le plus fréquent</th><th scope="col">Vainqueurs les plus fréquents</th></tr></thead>
        <tbody>{ensemble.lineups.map(lineup => <tr key={lineup.id}>
          <th scope="row">{lineup.openCandidates.map(person).join(", ") || "Aucun"}<small>{lineup.configurations} configurations · {lineup.pollsters} instituts</small></th>
          <td>{lineup.duels[0].key.split("|").map(person).join(" – ")} · {pct(lineup.duels[0].count / lineup.paths * 100)}</td>
          <td>{lineup.winners.slice(0, 3).map(winner => `${person(winner.candidate)} ${pct(winner.count / lineup.paths * 100)}`).join(" · ")}</td>
        </tr>)}</tbody>
      </table>
    </section>}
    <div className="possibility-method"><strong>Comment lire ce graphe</strong><p>{year === 2017 ? "Les trajectoires sont issues d’un modèle expérimental ajusté sur des annotations incomplètes de 2017. Leurs acteurs sont fictifs ; elles ne simulent pas les intentions de vote. Les observations et le réglage ne sont pas indépendants." : year === 2022 ? "Les événements proviennent du jeu rétrospectif du projet ; certaines sources et dates restent à vérifier. Les variantes utilisent un panel synthétique. Le retrait de Jadot dans deux variantes est fictif." : "Les événements sont fictifs : un générateur à règles les tire semaine par semaine (déplacements, propositions, entretiens, soutiens, affaires judiciaires, débats, contexte, retraits). La réaction à chaque événement vient de 200 profils synthétiques interrogés à l’avance par un modèle de langage, sur des énoncés qui nomment le candidat, puis regroupés par âge. Chaque événement existe en trois intensités, avec un énoncé propre à chacune. Nous retranchons ce que ces profils déplacent face à des annonces neutres, imposons qu’une version plus forte ne déplace jamais moins qu’une version plus faible, puis retenons 42 % de l’effet. Ce calage vient de 55 événements de 2017 et 2022 ; le modèle n’y fait que légèrement mieux que l’absence d’effet. La mobilisation moyenne d’une campagne est déjà comprise dans notre hypothèse d’abstention : nous la retirons, et réduisons d’autant la dérive aléatoire. Une proposition ou une déclaration a une chance sur deux d’être mal reçue, une hypothèse de notre part ; dans un débat, le candidat jugé le plus convaincant et celui jugé en difficulté sont désignés au hasard. Ces deux tirages sont des limites à corriger. Ces réactions ne sont pas mesurées sur de vrais électeurs et leur exactitude n’est pas démontrée. Au premier tour, les parts varient selon une dérive et une erreur de sondage estimées sur ces deux élections. Les retraits sont rares, à une fréquence que nous avons choisie ; dans quelques tirages, Jordan Bardella remplace Marine Le Pen. Au second tour, les duels déjà sondés sont calés sur les sondages publiés, avec une marge d’erreur ; les autres reposent sur un modèle de transferts hypothétique. Ces résultats ne sont ni des sondages ni une prévision. L’épaisseur des lignes ne représente pas une probabilité."}</p></div>
    {year === 2017 && <details className="run-details"><summary>Voir les événements générés du parcours sélectionné</summary><p>Types d’événements simulés avec des acteurs fictifs ; les événements observés sont indiqués en orange dans le graphe.</p><ol>{history.paths2017[path].weeks.map(w => <li key={w.week}><strong>Semaine {w.week + 1}</strong><span>{w.types.length ? w.types.map(title).join(", ") : "Aucun événement généré"}</span></li>)}</ol></details>}
    {year === 2022 && last && <details className="run-details"><summary>Voir le dernier état simulé de la variante sélectionnée</summary><p>Parts parmi les choix exprimés du modèle, exposition supposée de 100 %. Ce ne sont pas des résultats électoraux.</p><ul>{Object.entries(last.shares).sort((a,b) => b[1]-a[1]).slice(0,5).map(([id,value]) => <li key={id}>{id.replaceAll("-", " ")} <strong>{pct(value)}</strong></li>)}</ul></details>}
    {selection && showSheet && <section className="event-sheet" aria-label="Détail de l’événement" aria-live="polite"><div className="sheet-header"><div><p className="possibility-kicker">{selection.kind === "observed" ? `Événement observé · ${formatDate(selection.event.date)}` : selection.kind === "counterfactual" ? "Événement fictif · 20 mars 2022" : `Événement fictif · semaine ${selection.week + 1}`}</p><h2>{selection.kind === "observed" ? selection.event.title : selection.kind === "counterfactual" ? "Retrait fictif de Yannick Jadot" : title(selection.type)}</h2></div><button type="button" className="sheet-close" onClick={() => setShowSheet(false)} aria-label="Fermer le détail">×</button></div>{selection.kind === "observed" ? <>{selection.event.description && <p>{selection.event.description}</p>}{selection.event.url ? <a href={selection.event.url} target="_blank" rel="noreferrer">Lire la source ↗</a> : <p>Événement issu du jeu historique du projet.</p>}</> : selection.kind === "counterfactual" ? <p>Cette variante suppose un retrait fictif de Yannick Jadot et un transfert de ses intentions vers {selection.target}. Il ne s’agit pas d’un événement observé.</p> : <><p>Événement généré pour ce parcours ; la date correspond au début de la semaine, pas au jour précis de l’événement.{(selection.count ?? 1) > 1 && ` Ce type d’événement a été tiré ${selection.count} fois cette semaine : ce sont des occurrences distinctes, sans détail propre dans le modèle.`}</p><p><strong>À partir du {formatDate(weekStart(selection.week))}</strong>{selection.actors.length > 0 && <> · Acteur : {selection.actors.map(person).join(", ")}</>}{selection.targets.length > 0 && <> · Cible : {selection.targets.map(person).join(", ")}</>}{selection.reception && <> · Tirée au sort : {selection.reception === "unpopular" ? "mal reçue" : "bien reçue"}</>}{selection.strong && selection.weak && <> · Tirés au sort, faute de modèle de la performance : {person(selection.strong)} jugé le plus convaincant, {person(selection.weak)} en difficulté</>}</p>{selection.effect && <><p><strong>Effet simulé sur les inscrits{(selection.count ?? 1) > 1 && " (première occurrence)"} :</strong> {Object.entries(selection.effect).map(([id, value]) => `${choice(id)} ${points(value)}`).join(" · ")}</p>{selection.byAge && <p>{choice(Object.keys(selection.effect)[0])} selon l’âge : {Object.entries(selection.byAge).map(([band, value]) => `${band} ans ${points(value)}`).join(" · ")}</p>}</>}</>}</section>}
  </main>;
}
