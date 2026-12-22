"use client";

import Link from "next/link";
import { useState } from "react";
import { TwoRoundGraph, type GraphEvent } from "./TwoRoundGraph";
import { YearSwitch } from "./YearSwitch";
import { useYear } from "./useYear";
import { candidateName, ensembles, eventName, frDate, weekStart, type Ensemble, type Year } from "./ensemble-data";
import "./possibility-graph.css";

const points = (value: number) => `${value > 0 ? "+" : "−"}${Math.abs(value * 100).toLocaleString("fr-FR", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} pt`;

function SimulatedDetail({ ensemble, event }: { ensemble: Ensemble; event: Extract<GraphEvent, { kind: "simulated" }> }) {
  const person = (id: string) => candidateName(ensemble, id);
  const choice = (id: string) => id === "abstention" ? "Abstention" : person(id);
  const effects = Object.entries(event.effect ?? {});
  const facts = [
    ["Acteur", event.actors.map(person).join(", ")],
    ["Cible", event.targets.map(person).join(", ")],
    ["Réception (tirée au sort)", event.reception && (event.reception === "unpopular" ? "Mal reçue" : "Bien reçue")],
    ["Jugé le plus convaincant (au sort)", event.strong && person(event.strong)],
    ["Jugé en difficulté (au sort)", event.weak && person(event.weak)],
  ].filter(([, value]) => value);
  const repeats = event.count ?? 1;
  return <>
    {facts.length > 0 && <dl className="event-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
    {effects.length > 0 && <>
      <h3>Effet simulé sur les inscrits</h3>
      <ul className="effect-list">{effects.map(([id, value]) => <li key={id}><span>{choice(id)}</span><b className={value > 0 ? "is-up" : ""}>{points(value)}</b></li>)}</ul>
      {event.byAge && <><h3>{choice(effects[0][0])} selon l’âge</h3><dl className="effect-ages">{Object.entries(event.byAge).map(([band, value]) => <div key={band}><dt>{band} ans</dt><dd>{points(value)}</dd></div>)}</dl></>}
    </>}
    <p className="sheet-note">Date indicative : début de la semaine.{repeats > 1 && ` Tiré ${repeats} fois cette semaine ; l’effet montré est celui de la première occurrence.`}</p>
  </>;
}

export function PossibilityGraph() {
  const [year, setYear] = useYear();
  const [path, setPath] = useState(0);
  const [activeDuel, setActiveDuel] = useState<string | null>(null);
  const [activeWinner, setActiveWinner] = useState<string | null>(null);
  const [selection, setSelection] = useState<GraphEvent | null>(null);
  const changeYear = (next: Year) => { setYear(next); setPath(0); setActiveDuel(null); setActiveWinner(null); setSelection(null); };
  const ensemble = ensembles[year];
  const home = year === 2027 ? "/scenarios/" : `/scenarios/?annee=${year}`;

  return <main id="contenu" className="possibility">
    <header className="possibility-intro"><p className="possibility-kicker"><Link href={home}>← Résultats et méthode</Link></p><h1>Les trajectoires</h1></header>
    <YearSwitch year={year} onChange={changeYear} />
    <div className="possibility-legend"><span><i className="legend-line" /> Parcours enregistré</span><span><i className="legend-active" /> Parcours sélectionné</span><span><i className="legend-observed" /> Événement observé</span><span><i className="legend-diamond" /> Événement simulé</span></div>
    <nav className="rounds-navigation" aria-label="Accéder aux résultats"><a href="#premier-tour">Premier tour ↓</a><a href="#second-tour">Second tour ↓</a></nav>
    <TwoRoundGraph key={year} year={year} path={path} activeDuel={activeDuel} activeWinner={activeWinner} onEvent={setSelection} onChange={next => { setActiveDuel(next.duel); setActiveWinner(next.winner); if (next.path !== undefined) setPath(next.path); setSelection(null); }} />
    {selection && <section className="event-sheet" aria-label="Détail de l’événement" aria-live="polite"><div className="sheet-header"><div><p className="possibility-kicker">{selection.kind === "observed" ? `Observé · ${frDate(selection.event.date, "short", true)}` : `Fictif · semaine du ${frDate(weekStart(ensemble, selection.week), "short", true)}`}</p><h2>{selection.kind === "observed" ? selection.event.title : eventName(selection.type)}</h2></div><button type="button" className="sheet-close" onClick={() => setSelection(null)} aria-label="Fermer le détail">×</button></div>{selection.kind === "observed" ? <>{selection.event.description && <p>{selection.event.description}</p>}{selection.event.url ? <a href={selection.event.url} target="_blank" rel="noreferrer">Lire la source ↗</a> : <p>Événement issu du jeu historique du projet.</p>}</> : <SimulatedDetail ensemble={ensemble} event={selection} />}</section>}
  </main>;
}
