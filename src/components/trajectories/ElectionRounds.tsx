"use client";

import { useState } from "react";
import results from "../../data/scenario-election-results.json";
import { candidateName, duelKey, ensembles, type Ensemble, type EnsembleDuel, type EnsemblePath, type Year } from "./ensemble-data";

const percent = (value: number, precision = 1) => `${value.toLocaleString("fr-FR", { minimumFractionDigits: precision, maximumFractionDigits: precision })} %`;
const points = (value: number) => value.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const day = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const freq = (n: number, total: number) => percent(100 * n / total);

function RunoffFlow({ ensemble, duel, example, activeWinner, onWinnerChange }: { ensemble: Ensemble; duel: EnsembleDuel; example: EnsemblePath; activeWinner: string | null; onWinnerChange: (candidate: string | null) => void }) {
  const [a, b] = duel.candidates;
  const name = (id: string) => candidateName(ensemble, id);
  return <div className="runoff-flow" aria-label={`Issues simulées pour ${name(a)} contre ${name(b)}`}>
    <div className="flow-origin"><span>DUEL SÉLECTIONNÉ</span><strong>{name(a)} – {name(b)}</strong><small>{freq(duel.count, ensemble.provenance.paths)} des parcours · {duel.count} tirages</small></div>
    <div className="runoff-events"><p>Événements fictifs de la trajectoire exemple · graine {example.seed}</p>{example.runoff.shocks.map(shock => <details key={shock.id}><summary><span className="runoff-event-diamond" />{shock.title}</summary><p>{Math.abs(shock.logOddsShift) < 0.005 ? "Choc simulé proche de zéro." : `Choc fictif favorable à ${name(example.runoff.finalists[shock.logOddsShift > 0 ? 0 : 1])}.`} Il modifie uniquement la répartition des électeurs des candidats éliminés dans ce modèle.</p></details>)}<p>Les branches ci-dessous regroupent tous les tirages de ce duel, et pas uniquement cet exemple.</p></div>
    <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true"><path d="M300 4 C300 50 150 45 150 98" className={`runoff-ribbon ${activeWinner && activeWinner !== a ? "is-muted" : ""}`} style={{strokeWidth: duel.wins[a] ? 3 + 18 * duel.wins[a] / duel.count : 0}}/><path d="M300 4 C300 50 450 45 450 98" className={`runoff-ribbon ${activeWinner && activeWinner !== b ? "is-muted" : ""}`} style={{strokeWidth: duel.wins[b] ? 3 + 18 * duel.wins[b] / duel.count : 0}}/></svg>
    <div className="flow-outcomes">{[a,b].map(candidate => <button key={candidate} type="button" disabled={duel.wins[candidate] === 0} className={activeWinner === candidate ? "is-selected" : ""} aria-pressed={activeWinner === candidate} onClick={() => onWinnerChange(activeWinner === candidate ? null : candidate)}><small>VICTOIRE SIMULÉE</small><strong>{name(candidate)}</strong><b>{freq(duel.wins[candidate], duel.count)}</b><span>{duel.wins[candidate]} / {duel.count} si ce duel a lieu</span></button>)}</div>
  </div>;
}

export function ElectionRounds({ year }: { year: Year }) {
  const [path, setPath] = useState(0);
  const [activeDuel, setActiveDuel] = useState<string | null>(null);
  const [activeWinner, setActiveWinner] = useState<string | null>(null);
  const ensemble = ensembles[year];
  const roundDates = ensemble.runoffAssumptions.secondRoundDates;
  const name = (id: string) => candidateName(ensemble, id);
  const [archivedDuel, setArchivedDuel] = useState(0);
  const model = year === 2027 ? null : results[String(year) as "2017" | "2022"];
  const historicDuels = model?.duels ?? [];
  const chosenArchive = historicDuels[Math.min(archivedDuel, historicDuels.length - 1)];
  const actualFirst = model ? Object.entries(model.results.premier_tour).sort((a,b) => b[1] - a[1]) : [];
  const actualSecond = model ? Object.entries(model.results.second_tour).sort((a,b) => b[1] - a[1]) : [];
  const selectedPath = ensemble.paths[Math.min(path, ensemble.paths.length - 1)];
  const shares = selectedPath.firstRound;
  const simulatedFirst = Object.entries(shares).filter(([id]) => id !== "other" && id !== "abstention").sort((a,b) => {
    // The generator resolves ties randomly; keep its actual finalists in their drawn order.
    const ai = selectedPath.runoff.finalists.indexOf(a[0]);
    const bi = selectedPath.runoff.finalists.indexOf(b[0]);
    return ai >= 0 && bi >= 0 ? ai - bi : ai >= 0 ? -1 : bi >= 0 ? 1 : b[1] - a[1];
  }).slice(0,5);
  const total = ensemble.provenance.paths;
  const selectedDuel = ensemble.duels.find(duel => duel.key === (activeDuel ?? duelKey(selectedPath.runoff.finalists))) ?? ensemble.duels[0];
  function selectDuel(key: string) {
    if (activeDuel === key) { setActiveDuel(null); setActiveWinner(null); return; }
    setActiveDuel(key); setActiveWinner(null);
    const index = ensemble.paths.findIndex(item => duelKey(item.runoff.finalists) === key);
    if (index >= 0) setPath(index);
  }
  function duelButton(duel: EnsembleDuel) {
    return <button key={duel.key} type="button" className={`duel-option ${selectedDuel.key === duel.key ? "is-selected" : ""}`} aria-pressed={selectedDuel.key === duel.key} onClick={() => selectDuel(duel.key)}><span><b>{name(duel.candidates[0])}</b><i>contre</i><b>{name(duel.candidates[1])}</b></span><strong>{freq(duel.count,total)}</strong><small>{duel.count.toLocaleString("fr-FR")} / {total.toLocaleString("fr-FR")} tirages</small></button>;
  }
  function selectWinner(candidate: string | null) {
    setActiveDuel(selectedDuel.key); setActiveWinner(candidate);
    const index = ensemble.paths.findIndex(item => duelKey(item.runoff.finalists) === selectedDuel.key && (!candidate || item.runoff.winner === candidate));
    if (index >= 0) setPath(index);
  }
  return <section className="election-rounds" aria-label={`Premier et second tour ${year}`}>
    <div className="round-divider"><span>PREMIER TOUR · {day(roundDates.first).toUpperCase()}{year === 2027 && " · DATE DU SCÉNARIO"}</span></div>
    <div className="round-heading"><div><p className="possibility-kicker">01 / Premier tour</p><h2>{year === 2027 ? "Résultats simulés du premier tour" : "Premier tour : observé et simulé"}</h2></div><p>La probabilité simulée d’un duel est sa fréquence parmi {total.toLocaleString("fr-FR")} tirages. L’abstention et le groupe « autres / non exprimés » sont exclus. Il s’agit d’un modèle illustratif, pas d’une prévision.{model && " Les scores observés sont en pourcentage des suffrages exprimés."}</p></div>
    {model && <><p className="possibility-label">Résultat observé</p><div className="actual-results" aria-label="Résultats observés du premier tour">{actualFirst.map(([candidate, value], i) => <div key={candidate} className={i < 2 ? "qualified" : ""}><span>{candidate}{i < 2 && <small>QUALIFIÉ</small>}</span><strong>{percent(value, 2)}</strong></div>)}</div></>}<div className="scenario-standings"><p><strong>Trajectoire exemple · graine {selectedPath.seed}</strong> — parts simulées parmi les inscrits, jour du vote</p><div>{simulatedFirst.map(([id,value],i) => <span key={id}>{i+1}. {name(id)} <strong>{percent(value * 100)}</strong></span>)}</div></div>
    <div className="duel-heading"><h3>Duels simulés</h3><span>PROBABILITÉ DU MODÈLE · FRÉQUENCE</span></div>
    <div className="duel-list" role="group" aria-label="Duels les plus fréquents">{ensemble.duels.slice(0, 6).map(duelButton)}</div>{ensemble.duels.length > 6 && <details className="more-duels"><summary>Voir les {ensemble.duels.length - 6} autres duels simulés</summary><div className="duel-list" role="group" aria-label="Autres duels simulés">{ensemble.duels.slice(6).map(duelButton)}</div></details>}
    <RunoffFlow ensemble={ensemble} duel={selectedDuel} example={selectedPath} activeWinner={activeWinner} onWinnerChange={selectWinner} /><p className="flow-jump">Une fréquence de 0 ou 100 % signifie qu’aucune autre issue n’est apparue pour ce duel dans cet échantillon.</p>
    {model && <>
      <div className="duel-heading"><h3>Duels envisagés avant le vote</h3><span>MODÈLE ARCHIVÉ · {day(model.datePrevision).toUpperCase()}</span></div>
      <div className="duel-list" role="group" aria-label="Choisir un duel archivé">{historicDuels.map((duel, i) => {const actual = actualSecond.every(([candidate]) => candidate === duel.a || candidate === duel.b); return <button key={`${duel.a}-${duel.b}`} type="button" className={`duel-option ${archivedDuel === i ? "is-selected" : ""}`} aria-pressed={archivedDuel === i} onClick={() => setArchivedDuel(i)}><span><b>{duel.a}</b><i>contre</i><b>{duel.b}</b></span><strong>{percent(duel.p_duel * 100)}</strong><small>{actual ? "DUEL OBSERVÉ" : "HYPOTHÈSE AVANT VOTE"}</small></button>;})}</div>
    </>}
    <div className="round-divider second"><span>SECOND TOUR · {day(roundDates.second).toUpperCase()}{year === 2027 && " · DATE DU SCÉNARIO"}</span></div>
    <div className="round-heading"><div><p className="possibility-kicker">02 / Second tour</p><h2>{year === 2027 ? "Victoires simulées" : "Second tour : observé et simulé"}</h2></div><p>Les pourcentages simulés comptent les victoires sur tous les tirages, tous duels confondus. Ils découlent d’hypothèses illustratives de transfert et de participation.</p></div>
    {model && <><div className="runoff-results" aria-label="Résultats observés du second tour">{actualSecond.map(([candidate,value],i) => <div key={candidate} className={i === 0 ? "winner" : ""}><small>{i === 0 ? "ÉLU" : "SECOND TOUR"}</small><strong>{candidate}</strong><b>{percent(value, 2)}</b><span>des suffrages exprimés</span></div>)}</div>{chosenArchive && <div className="conditional-outcome"><p className="possibility-label">MODÈLE ARCHIVÉ · SI LE DUEL {chosenArchive.a.toUpperCase()} – {chosenArchive.b.toUpperCase()} A LIEU</p><div><span>{chosenArchive.a}<strong>{percent(chosenArchive.p_a_gagne * 100)}</strong></span><span>{chosenArchive.b}<strong>{percent((1 - chosenArchive.p_a_gagne) * 100)}</strong></span></div><p>Probabilités de victoire conditionnelles au duel, issues de la prévision archivée du {day(model.datePrevision)}. Elles ne sont pas calculées à partir des trajectoires affichées ci-dessus.</p></div>}<p className="round-source">Prévisions archivées et résultats : <a href="https://dapreslessondages.fr/donnees/" target="_blank" rel="noreferrer">D’après les sondages</a> ; données de sondages : <a href={model.source} target="_blank" rel="noreferrer">{year === 2017 ? "Depuis1958" : "NSPPolls"}</a> ({model.licence}).</p></>}<><div className="winner-list" aria-label="Fréquence des victoires simulées">{ensemble.winners.map(row => <div key={row.candidate}><span>{name(row.candidate)}</span><strong>{freq(row.count,total)}</strong><small>{row.count.toLocaleString("fr-FR")} / {total.toLocaleString("fr-FR")}</small></div>)}</div><details className="runoff-assumptions"><summary>Voir le second tour de cette trajectoire et les hypothèses</summary><p>Dans cette trajectoire, {name(selectedPath.runoff.winner)} gagne contre {selectedPath.runoff.finalists.filter(id => id !== selectedPath.runoff.winner).map(name).join(", ")} : {percent(selectedPath.runoff.shares[selectedPath.runoff.winner] * 100)} des suffrages valides modélisés.</p><ol>{selectedPath.runoff.shocks.map(shock => <li key={shock.id}><strong>{shock.title}</strong><span>{Math.abs(shock.logOddsShift) < 0.005 ? "Effet simulé proche de zéro" : `Choc fictif favorable à ${name(selectedPath.runoff.finalists[shock.logOddsShift > 0 ? 0 : 1])}`}</span></li>)}</ol><p>Hypothèses fixées avant les tirages : {percent(ensemble.runoffAssumptions.ownRetention * 100,0)} des électeurs de chaque finaliste lui restent fidèles, {percent(ensemble.runoffAssumptions.ownCrossVote * 100,0)} votent pour l’autre et {percent((1-ensemble.runoffAssumptions.ownRetention-ensemble.runoffAssumptions.ownCrossVote)*100,0)} ne votent pas ; {percent(ensemble.runoffAssumptions.eliminatedTurnout * 100,0)} des électeurs des candidats éliminés participent et se répartissent selon une distance politique supposée et trois chocs aléatoires. L’abstention et le groupe « autres / non exprimés » ne sont pas redistribués ; ce dernier contient aussi des intentions exprimées pour des candidats non représentés.</p><p>La liste de candidats et les dates sont des hypothèses. Les positions politiques et l’échelle de distance sont des valeurs arbitraires, sans estimation individuelle.</p><p><strong>Positions supposées :</strong> {Object.entries(ensemble.runoffAssumptions.candidatePositions).sort((a,b) => a[1]-b[1]).map(([id,value]) => `${name(id)} : ${value.toLocaleString("fr-FR")}`).join(" · ")} ; échelle de distance : {ensemble.runoffAssumptions.distanceScale.toLocaleString("fr-FR")}.</p></details><p className="round-source">Chaque tirage contribue un poids de {percent(100 / total, 3)} ; ce poids n’est pas la probabilité de sa séquence exacte. Les fréquences dépendent de ces hypothèses, ne sont pas calibrées et ne constituent pas une prévision électorale.{ensemble.validation && <> Dans un second ensemble indépendant de {ensemble.validation.paths.toLocaleString("fr-FR")} tirages, l’écart maximal est de {points(ensemble.validation.maxDuelFrequencyDifference * 100)} point(s) pour les duels et de {points(ensemble.validation.maxWinnerFrequencyDifference * 100)} point(s) pour les vainqueurs. Les duels rares et leurs résultats conditionnels sont moins stables.</>}</p></>
  </section>;
}
