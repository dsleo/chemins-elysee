"use client";

import Link from "next/link";
import history from "../../data/scenario-history.json";
import { ElectionRounds } from "./ElectionRounds";
import { YearSwitch } from "./YearSwitch";
import { useYear } from "./useYear";
import { candidateName, ensembles, frDate } from "./ensemble-data";
import "./possibility-graph.css";

const pct = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} %`;

export function ScenarioHome() {
  const [year, setYear] = useYear();
  const ensemble = ensembles[year];
  const person = (id: string) => candidateName(ensemble, id);
  const events: { date: string; title: string; url?: string }[] = year === 2017 ? history.events2017 : year === 2022 ? history.events2022 : [];
  const total = ensemble.provenance.paths.toLocaleString("fr-FR");

  return <main id="contenu" className="possibility">
    <header className="possibility-intro"><p className="possibility-kicker">Laboratoire de trajectoires / Présidentielle française</p><h1>Les chemins de l’Élysée</h1><p>La même expérience pour 2017, 2022 et 2027 : {total} campagnes fictives simulées par élection, puis les deux tours.</p></header>
    <YearSwitch year={year} onChange={setYear} />
    <Link className="explore-link" href={year === 2027 ? "/scenarios/trajectoires/" : `/scenarios/trajectoires/?annee=${year}`}>Explorer les trajectoires →</Link>
    <ElectionRounds key={year} year={year} />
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
    {events.length > 0 && <details className="run-details"><summary>Ce qui s’est passé pendant la campagne</summary><ol>{events.map(event => <li key={`${event.date}-${event.title}`}><strong>{frDate(event.date, "short", true)}</strong><span>{event.url ? <a href={event.url} target="_blank" rel="noreferrer">{event.title}</a> : event.title}</span></li>)}</ol></details>}
    <div className="possibility-method"><strong>Comment c’est calculé</strong><div>
      <p>Les événements sont fictifs : un générateur à règles les tire semaine par semaine (déplacements, propositions, entretiens, soutiens, affaires judiciaires, débats, contexte, retraits). {year === 2027
        ? "La réaction à chaque événement vient de 200 profils synthétiques interrogés à l’avance par un modèle de langage, sur des énoncés qui nomment le candidat, puis regroupés par âge. Chaque événement existe en trois intensités. Nous retranchons ce que ces profils déplacent face à des annonces neutres, imposons qu’une version plus forte ne déplace jamais moins qu’une version plus faible, puis retenons 42 % de l’effet. Ce calage vient de 55 événements de 2017 et 2022 ; le modèle n’y fait que légèrement mieux que l’absence d’effet."
        : "Les réactions des profils synthétiques nomment des candidats de 2027 : pour les élections passées, nous les réduisons à une règle sans noms (type d’événement et distance gauche-droite), qui déplace 42 % de l’effet. La simulation part de la moyenne des sondages à la même distance du scrutin, avec une incertitude estimée sur l’autre élection. La liste des candidats et leurs positions sont fixées en sachant ce qui s’est passé : ce n’est pas un test à l’aveugle."}</p>
      <p>Une proposition ou une déclaration a une chance sur deux d’être mal reçue, une hypothèse de notre part ; dans un débat, le candidat jugé le plus convaincant et celui jugé en difficulté sont désignés au hasard. Au premier tour, les parts varient aussi selon une dérive et une erreur de sondage. Au second tour, {year === 2027 ? "les duels déjà sondés sont calés sur les sondages publiés, avec une marge d’erreur ; les autres reposent" : "tous les duels reposent"} sur un modèle de transferts hypothétique. Ces résultats ne sont ni des sondages ni une prévision.</p>
      <p>Sur le graphe, les lignes sont des exemples choisis parmi les tirages : leur épaisseur n’est pas une probabilité, et leur position horizontale mène aux duels et aux vainqueurs, ce n’est pas une échelle de score. Les pourcentages utilisent tous les tirages.</p>
    </div></div>
  </main>;
}
