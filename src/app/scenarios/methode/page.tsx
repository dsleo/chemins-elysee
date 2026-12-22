import type { Metadata } from "next";
import Link from "next/link";
import katex from "katex";
import { RadarHeader } from "../../../components/radar/RadarHeader";
import { pollCandidates } from "../../../data/radarData";
import { pageMetadata } from "../../../lib/metadata";
import noise from "../../../../configs/trajectories/first-round-noise.json";
import polls from "../../../../configs/trajectories/poll-inputs-2027.json";
import eventTest from "../../../../data/trajectories/historical/event-backtest.json";
import pathTest from "../../../../data/trajectories/historical/ensemble-backtest.json";
import e2017 from "../../../data/scenario-ensemble-2017.json";
import e2022 from "../../../data/scenario-ensemble-2022.json";
import e2027 from "../../../data/scenario-ensemble-2027.json";
import "../../../components/radar/radar.css";
import "../../../components/trajectories/possibility-graph.css";
import "katex/dist/katex.min.css";
import "./methode.css";

export const metadata: Metadata = pageMetadata(
  "Comment la campagne est simulée",
  "Le modèle des scénarios, écrit mathématiquement, et ce que les campagnes de 2017 et 2022 ont appris.",
);

const num = (value: number, digits = 2) => value.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const pct = (share: number) => `${num(100 * share, 0)} %`;

/** A LaTeX number with the French decimal comma. */
const tn = (value: number, digits = 2) => num(value, digits).replace(",", "{,}").replace(/\s/g, "\\,");

// KaTeX runs at build time: the page ships HTML and MathML, no script.
const tex = (source: string, displayMode = false) => ({ __html: katex.renderToString(source, { displayMode }) });
const Eq = ({ children }: { children: string }) => <div className="eq" tabIndex={0} dangerouslySetInnerHTML={tex(children, true)} />;
const M = ({ children }: { children: string }) => <span dangerouslySetInnerHTML={tex(children)} />;

/** Sign agreement and average move on the candidate each past event is about, by event type. */
function byType() {
  const found: Record<string, { right: number; total: number; predicted: number; observed: number }> = {};
  for (const event of eventTest.events["2017"].concat(eventTest.events["2022"] as never)) {
    for (const subject of event.subjects) {
      const cell = (event.cells as unknown as Record<string, number[]>)[subject];
      if (!cell) continue;
      const row = (found[event.type] ??= { right: 0, total: 0, predicted: 0, observed: 0 });
      row.total += 1;
      row.right += Number(cell[0] * cell[1] > 0);
      row.predicted += cell[0];
      row.observed += cell[1];
    }
  }
  return Object.entries(found).sort((a, b) => b[1].total - a[1].total);
}

const TYPES: Record<string, string> = {
  campaign_visit: "Déplacement", campaign_interview: "Entretien", endorsement: "Ralliement", proposal: "Proposition",
  statement: "Déclaration", agreement_ratified: "Accord de parti", investigation_opened: "Enquête ouverte",
  decision_issued: "Jugement",
};

export default function SimulationMethodPage() {
  const run = e2027.provenance;
  const { error, transferFit: fit } = polls;
  const tests = pathTest.elections;
  const events = eventTest.pooled;

  return (
    <>
      <RadarHeader active="scenario" />
      <main className="possibility method-doc" id="contenu">
        <header className="possibility-intro">
          <p className="possibility-kicker">Méthode</p>
          <h1>Comment la campagne est simulée</h1>
          <p>Ce n’est pas une prévision. C’est un générateur de campagnes possibles : {num(run.paths, 0)} tirages indépendants, chacun allant des derniers sondages au vainqueur du second tour. Cette page donne les équations, les paramètres, leur origine et ce que les campagnes passées permettent, ou non, de vérifier.</p>
        </header>

        <nav aria-label="Sommaire">
          <ol>
            {["Vue d’ensemble", "Point de départ", "Calendrier des événements", "Effet d’un événement", "Retraits et remplacements", "Incertitude du premier tour", "Second tour", "Ce que les campagnes passées ont appris", "Limites"].map((title, index) => (
              <li key={title}><a href={`#s${index + 1}`}>{title}</a></li>
            ))}
          </ol>
        </nav>

        <section id="s1">
          <h2>1. Vue d’ensemble</h2>
          <p>L’état de la campagne à la semaine <M>{String.raw`t`}</M> est un vecteur de parts des inscrits sur les candidats, l’abstention et « autres » :</p>
          <Eq>{String.raw`s_t\in\Delta^{K+1},\qquad \sum_{k} s_{t,k}=1`}</Eq>
          <p>Un tirage enchaîne : une composition du bulletin, un calendrier aléatoire d’événements, leurs effets appliqués un par un à cinq tranches d’âge, puis une dérive d’opinion et une erreur de sondage, et enfin un duel. Toute probabilité affichée est une fréquence sur les tirages, par exemple :</p>
          <Eq>{String.raw`\Pr(c \text{ l’emporte})\approx\frac1N\sum_{n=1}^{N}\mathbf 1\{\text{vainqueur}_n=c\},\qquad N=${tn(run.paths, 0)}`}</Eq>
          <p>Aucun modèle de langage n’est appelé pendant la simulation : toutes les réactions sont calculées à l’avance. L’écart d’échantillonnage est au plus d’environ 1,1 point (écart-type d’une fréquence sur {num(run.paths, 0)} tirages) ; une seconde série de 1 000 graines sert de contrôle (écart maximal observé sur un vainqueur : {num(100 * e2027.validation.maxWinnerFrequencyDifference, 1)} points).</p>
        </section>

        <section id="s2">
          <h2>2. Point de départ</h2>
          <p><strong>Sondages.</strong> Chaque sondage est ramené à 100 % des intentions exprimées. La moyenne est faite par institut, puis entre instituts (fenêtre de 45 jours, sondages au {new Date(polls.asOf).toLocaleDateString("fr-FR")}) :</p>
          <Eq>{String.raw`p_c=\frac{1}{|H|}\sum_{h\in H}\frac{1}{n_h}\sum_{r\in h}p_{c,r}`}</Eq>
          <p><strong>Bulletins.</strong> Les instituts ne s’accordent pas sur la présence d’Attal, Philippe, Retailleau et Lisnard. Chaque combinaison testée au moins 4 fois par 2 instituts forme un bulletin avec ses propres moyennes ({e2027.lineups.length} bulletins, à poids égaux : c’est un choix). L’abstention et « autres » sont des hypothèses fixes.</p>
          <p><strong>Panel.</strong> 200 profils synthétiques, tirés dans un index de 115 011 profils et pondérés par âge × sexe × région (INSEE 2022), sont regroupés en 5 tranches d’âge. Le tableau tranche × choix est ajusté par calage itératif (<em>raking</em>) pour respecter à la fois le poids <M>{String.raw`w_b`}</M> de chaque tranche et les parts du bulletin :</p>
          <Eq>{String.raw`\sum_b w_b\,s_{b,c}=s_c,\qquad \sum_c s_{b,c}=1`}</Eq>
        </section>

        <section id="s3">
          <h2>3. Calendrier des événements</h2>
          <p>La campagne compte {run.weeks} semaines à partir du {new Date(run.start).toLocaleDateString("fr-FR")}. Deux flux d’événements (actions de campagne ; contexte et justice) suivent le même modèle. Pour chaque tirage, un rythme et une répartition des types sont d’abord tirés de leur loi a posteriori, ajustée sur 20 semaines de 2017 :</p>
          <Eq>{String.raw`\lambda\sim\mathrm{Gamma}\!\left(n+\tfrac12,\;20\right),\qquad \theta\sim\mathrm{Dirichlet}(n_1+\alpha,\dots,n_m+\alpha)`}</Eq>
          <p>puis, chaque semaine, un nombre d’événements et leurs types :</p>
          <Eq>{String.raw`N_t\sim\mathrm{Poisson}(\lambda),\qquad \mathrm{type}_{t,e}\sim\mathrm{Cat}(\theta)`}</Eq>
          <div className="method-table"><table>
            <thead><tr><th>Flux</th><th>n observés en 2017</th><th>Moyenne par semaine</th><th>α</th></tr></thead>
            <tbody>
              <tr><th>Actions de campagne (13 types)</th><td>20</td><td>≈ 1,0</td><td>5</td></tr>
              <tr><th>Contexte et justice (6 types)</th><td>27</td><td>≈ 1,4</td><td>2</td></tr>
            </tbody>
          </table></div>
          <p>Les types qui touchent aux candidatures (retrait, primaire) ne sont pas tirés ici, leur place reste vide : les retraits suivent leur propre règle (§ 5).</p>
          <p>Le candidat qui agit est tiré avec un poids croissant avec sa part de départ <M>{String.raw`s_c`}</M>, <M>{String.raw`K`}</M> étant le nombre d’options :</p>
          <Eq>{String.raw`\pi_c\;\propto\;\tfrac12+\tfrac12\,K\,s_c`}</Eq>
          <p>Quatre débats sont fixés au calendrier. Chaque événement reçoit une intensité : nulle 5 %, ordinaire 75 %, forte 17 %, extrême 3 %. Les événements de contexte sans candidat sont plafonnés à 55 % du total. Une affaire ouverte avance ensuite d’étape en étape (enquête, mise en examen, jugement, appel) avec des probabilités hebdomadaires tirées de 2017 ; celle de l’appel (30 %) est une hypothèse. Un candidat n’a qu’une affaire par campagne. Des délais minimaux sont supposés : 2 semaines avant l’enquête, 3 avant la mise en examen, 12 entre l’ouverture et un jugement, 1 avant un appel. Faire appel ne fait ni gagner ni perdre de voix.</p>
        </section>

        <section id="s4">
          <h2>4. Effet d’un événement</h2>
          <h3>Ce que les profils ont répondu</h3>
          <p>Avant toute simulation, chacun des 200 profils a réagi à chaque événement, avec le nom du candidat et un texte différent par intensité (603 cellules). La réponse est un seul transfert : une fraction <M>{String.raw`f_p`}</M> de la part d’un choix <M>{String.raw`i`}</M> passe vers un choix <M>{String.raw`j`}</M>. Trois événements neutres (météo, timbre, horaires de mairie) mesurent la dérive propre du modèle.</p>
          <h3>Des profils aux tranches d’âge</h3>
          <p>Pour l’événement <M>{String.raw`e`}</M> et la tranche <M>{String.raw`b`}</M>, la matrice de transfert est la fraction nette des électeurs de <M>{String.raw`i`}</M> qui passent à <M>{String.raw`j`}</M>, moins la moyenne des contrôles neutres :</p>
          <Eq>{String.raw`M_{b,e}(i\to j)=\frac{\sum_{p\in b,\;i\to j} w_p\, s_{p,i}\, f_p\,\rho_p}{\sum_{p\in b} w_p\, s_{p,i}}\;-\;\bar M^{\text{neutre}}_{b}(i\to j)`}</Eq>
          <p>La portée <M>{String.raw`\rho_p`}</M> vaut 1 si le profil appartient à un public que l’événement concerne (proposé par un modèle à partir de l’âge, du sexe, du diplôme, du métier, du ménage et de la densité), et {num(e2027.publics.outsideReach, 1)} sinon. Ce {num(e2027.publics.outsideReach, 1)} est une hypothèse.</p>
          <p><strong>Monotonie.</strong> Une version plus forte d’un même événement ne doit pas déplacer moins de voix. Avec <M>{String.raw`v_\ell`}</M> la variation totale de l’intensité <M>{String.raw`\ell`}</M>, on prend la régression isotone, puis on met les matrices à l’échelle ({num(run.monotonicAdjustments, 0)} cellules tranche × événement ajustées) :</p>
          <Eq>{String.raw`\hat u=\arg\min_{u}\sum_{\ell}(u_\ell-v_\ell)^2\quad\text{sous}\quad u_{\text{ord}}\le u_{\text{fort}}\le u_{\text{ext}}`}</Eq>
          <h3>Application à l’état courant</h3>
          <p>Seuls les candidats présents reçoivent ou perdent des voix. Avec <M>{String.raw`\mathbf e_i`}</M> le vecteur unité du choix <M>{String.raw`i`}</M> :</p>
          <Eq>{String.raw`s'_b=\Pi\Big[s_b+\sum_{i,j}M_{b,e}(i\to j)\,s_{b,i}\,(\mathbf e_j-\mathbf e_i)\Big]`}</Eq>
          <Eq>{String.raw`s_b\leftarrow(1-g)\,s_b+g\,s'_b,\qquad g=${tn(run.impactGain)}`}</Eq>
          <p><M>{String.raw`\Pi`}</M> met les valeurs négatives à zéro et renormalise sans toucher à « autres ». Le <strong>gain</strong> <M>{String.raw`g`}</M> est le seul paramètre de taille ajusté sur les campagnes passées (§ 8). Les effets ne s’estompent pas avec le temps : les données de 2022 ne permettent pas de le tester.</p>
          <p><strong>Deux tirages au sort assumés.</strong> Une proposition ou une déclaration est mal reçue une fois sur deux, et le gagnant et le perdant d’un débat sont choisis au hasard. Rien dans le modèle ne prédit ces deux choses.</p>
        </section>

        <section id="s5">
          <h2>5. Retraits et remplacements</h2>
          <p>Sur une campagne entière, la probabilité de retrait dépend de la part parmi les candidats : 0,2 % au-dessus de 10 %, 2 % entre 5 et 10 %, 8 % en dessous. Ces valeurs sont un jugement. Elles sont ramenées aux {run.weeks} semaines restantes par <M>{String.raw`1-(1-q)^{T/17}`}</M>. Au plus deux retraits ; Bardella peut remplacer Le Pen (3 %).</p>
          <p>Les voix du candidat <M>{String.raw`c`}</M> qui part vont aux candidats restants selon leur taille et leur proximité sur un axe gauche-droite <M>{String.raw`x`}</M> ; une fraction <M>{String.raw`a`}</M> part à l’abstention :</p>
          <Eq>{String.raw`R_{c\to j}=(1-a)\,\frac{s_j\,e^{-|x_j-x_c|/\mu}}{\sum_k s_k\,e^{-|x_k-x_c|/\mu}}`}</Eq>
          <p><M>{String.raw`\mu=${tn(e2027.transfer.scale)}`}</M> et <M>{String.raw`a=${tn(100 * e2027.transfer.nonExpressed, 1)}\,\%`}</M>, ajustés sur les seconds choix Ipsos/Cevipof de mars 2022 : écart moyen de {num(100 * e2027.transfer.meanGap, 1)} points par case, contre {num(100 * e2027.transfer.meanGapProportional, 1)} si l’on ignore la position politique (ajustement et mesure sur le même tableau).</p>
        </section>

        <section id="s6">
          <h2>6. Incertitude du premier tour</h2>
          <p>Aux événements s’ajoute une marche aléatoire sur le logarithme des parts entre candidats, plus une erreur finale. La volatilité dépend de la taille :</p>
          <Eq>{String.raw`\begin{aligned} y_{c,t}&=y_{c,t-1}+\sigma(s_{c,t})\,V_c\,z_{c,t}\\ \sigma(s)&=A\,\max(s,\,0{,}005)^{-\beta}\end{aligned}`}</Eq>
          <Eq>{String.raw`\begin{aligned} s_{c,t}&\propto s^{\text{évén.}}_{c,t}\,e^{y_{c,t}}\\ z_{c,t}&\sim\mathcal N(0,1),\qquad V_c^2=\frac{\nu-2}{\chi^2_\nu}\end{aligned}`}</Eq>
          <p><M>{String.raw`V_c`}</M> est tiré une fois par candidat et par campagne : il donne des queues de Student, donc des percées ou des effondrements durables. Paramètres estimés par maximum de vraisemblance sur les sondages de 2017 et 2022 :</p>
          <div className="method-table"><table>
            <thead><tr><th>Terme</th><th>A</th><th>β</th><th>ν</th><th>Observations</th></tr></thead>
            <tbody>
              {([["Dérive (par semaine)", noise.pooled.drift], ["Erreur finale (une fois)", noise.pooled.finalError]] as const).map(([label, block]) => (
                <tr key={label}><th>{label}</th><td>{num(block.scale, 3)}</td><td>{num(block.exponent)}</td><td>{block.df}</td><td>{block.observations}</td></tr>
              ))}
            </tbody>
          </table></div>
          <p><strong>Ne pas compter deux fois.</strong> La dérive historique contient déjà l’effet des événements. Sur 400 tirages à part, simulés avec et sans événements, on mesure la variance <M>{String.raw`R`}</M> qu’ils ajoutent, rapportée à celle de la dérive, et on réduit celle-ci :</p>
          <Eq>{String.raw`A\leftarrow A\sqrt{1-R},\qquad R=${tn(run.eventVarianceShareOfDrift, 3)}`}</Eq>
          <p>Les événements n’expliquent donc qu’environ {pct(run.eventVarianceShareOfDrift)} de la variance hebdomadaire : l’essentiel de la dispersion vient de la dérive. De même, la mobilisation moyenne produite par les événements est retirée de l’abstention, hypothèse qui vaut déjà pour le jour du vote.</p>
        </section>

        <section id="s7">
          <h2>7. Second tour</h2>
          <p>Les deux premiers se qualifient. Un candidat éliminé <M>{String.raw`c`}</M> vote pour <M>{String.raw`a`}</M> plutôt que <M>{String.raw`b`}</M> avec une probabilité logistique de la différence des distances, plus un choc <M>{String.raw`\eta`}</M> (consignes, débat, dernière semaine ; écarts-types 0,20 ; 0,25 ; 0,15) :</p>
          <Eq>{String.raw`q_c=\Lambda\!\left(\frac{|x_c-x_b|-|x_c-x_a|}{\delta}+\eta\right),\qquad \Lambda(u)=\frac{1}{1+e^{-u}}`}</Eq>
          <Eq>{String.raw`W_a=0{,}90\,s_a+0{,}05\,s_b+\tau\sum_{c\neq a,b}s_c\,q_c`}</Eq>
          <p>Positions <M>x</M> supposées, de la gauche à la droite : {Object.entries(e2027.runoffAssumptions.candidatePositions).filter(([id]) => (e2027.baselineShares as Record<string, number>)[id] > 0).sort((a, b) => a[1] - b[1]).map(([id, value]) => `${pollCandidates.find((item) => item.id === id)?.name ?? id} ${num(value)}`).join(" · ")}.</p>
          <p><M>{String.raw`\delta=${tn(fit.distanceScale)}`}</M> et la participation des éliminés <M>{String.raw`\tau=${tn(fit.eliminatedTurnout)}`}</M> sont ajustés sur les {fit.pairs} duels sondés. Pour un duel sondé, le sondage donne le niveau et le modèle seulement le mouvement (sa part <M>{String.raw`m_{\text{fin}}`}</M>, choc <M>{String.raw`\eta`}</M> compris, contre celle du départ), en logit :</p>
          <Eq>{String.raw`\begin{aligned}\operatorname{logit}\pi_a={}&\operatorname{logit}\pi_{\text{sondage}}\\&+\big(\operatorname{logit}m_{\text{fin}}-\operatorname{logit}m_{\text{départ}}\big)+\varepsilon\end{aligned}`}</Eq>
          <Eq>{String.raw`\varepsilon\sim\mathcal N\!\left(0,\;\sigma_{\text{duel}}^2+T\,\sigma_{\text{hebdo}}^2\right)`}</Eq>
          <p><M>{String.raw`\sigma_{\text{duel}}=${tn(error.duelLogitSd, 3)}`}</M> (erreur la veille du vote en 2017 et 2022, donc deux points seulement), <M>{String.raw`\sigma_{\text{hebdo}}=${tn(error.duelWeeklyLogitSd, 3)}`}</M> (mouvement des duels 2027 jusqu’ici). Pour un duel jamais sondé, dont tous ceux de Bardella, on garde la part du modèle avec <M>{String.raw`\sigma=${tn(error.unpolledLogitSd, 3)}`}</M> à la place de <M>{String.raw`\sigma_{\text{duel}}`}</M>.</p>
        </section>

        <section id="s8">
          <h2>8. Ce que les campagnes passées ont appris</h2>
          <h3>Ce qui en est tiré</h3>
          <div className="method-table"><table>
            <thead><tr><th>Paramètre</th><th>Source</th><th>Solidité</th></tr></thead>
            <tbody>
              <tr><th>Rythme et types d’événements</th><td>47 événements annotés, 2017</td><td>Recensement incomplet</td></tr>
              <tr><th>Dérive et erreur de sondage</th><td>2017 et 2022</td><td>Deux élections</td></tr>
              <tr><th>Taille des effets (gain)</th><td>{events.events} événements, 2017 et 2022</td><td>Intervalle large</td></tr>
              <tr><th>Reports après un retrait</th><td>Ipsos/Cevipof, 2022</td><td>Un seul tableau</td></tr>
              <tr><th>Erreur sur un duel</th><td>2017 et 2022</td><td>Deux points</td></tr>
              <tr><th>Probabilités de retrait</th><td>Jadot 2017, Taubira 2022</td><td>Jugement</td></tr>
            </tbody>
          </table></div>

          <h3>Test 1 : simuler 2017 et 2022 sans événements</h3>
          <p>Depuis environ 17 semaines avant le premier tour, avec seulement retraits, dérive et erreur ; chaque élection utilise le bruit estimé sur l’autre. Le bulletin et les positions politiques sont fixés en connaissant la suite.</p>
          <div className="method-table"><table>
            <thead><tr><th></th><th>2017</th><th>2022</th></tr></thead>
            <tbody>
              <tr><th>Résultats dans l’intervalle à 50 %</th><td>{tests["2017"].inside50} / {tests["2017"].candidates}</td><td>{tests["2022"].inside50} / {tests["2022"].candidates}</td></tr>
              <tr><th>Résultats dans l’intervalle à 90 %</th><td>{tests["2017"].inside90} / {tests["2017"].candidates}</td><td>{tests["2022"].inside90} / {tests["2022"].candidates}</td></tr>
              <tr><th>Probabilité du vrai duel</th><td>{pct(tests["2017"].probabilityActualFinalists)}</td><td>{pct(tests["2022"].probabilityActualFinalists)}</td></tr>
              <tr><th>Probabilité du vrai vainqueur</th><td>{pct(tests["2017"].probabilityActualWinner)}</td><td>{pct(tests["2022"].probabilityActualWinner)}</td></tr>
              <tr><th>CRPS moyen, points (bas = mieux)</th><td>{num(tests["2017"].meanCrpsPoints)}</td><td>{num(tests["2022"].meanCrpsPoints)}</td></tr>
            </tbody>
          </table></div>
          <p>Le CRPS compare toute la distribution simulée <M>{String.raw`F`}</M> au résultat <M>{String.raw`y`}</M> :</p>
          <Eq>{String.raw`\mathrm{CRPS}(F,y)=\mathbb E\,|X-y|-\tfrac12\,\mathbb E\,|X-X'|`}</Eq>

          <h3>Test 2 : les événements bougent-ils comme les sondages ?</h3>
          <p>Les noms sont retirés des cellules : pour chaque type d’événement, on garde ce qui passe entre le candidat concerné et l’abstention ou des rivaux proches, moyens ou lointains. La prédiction <M>{String.raw`h_k`}</M> est comparée à la variation <M>{String.raw`o_k`}</M> des sondages d’un même institut autour de {events.events} événements. Le gain minimise l’erreur quadratique :</p>
          <Eq>{String.raw`\hat g=\frac{\sum_k h_k\,o_k}{\sum_k h_k^2}=${tn(events.fittedGain)}`}</Eq>
          <p>Intervalle à 90 % par rééchantillonnage des événements : {num(events.gainBootstrap90[0])} à {num(events.gainBootstrap90[1])}. Ajusté séparément : {num(eventTest.elections["2017"].fittedGain)} (2017) et {num(eventTest.elections["2022"].fittedGain)} (2022). Corrélation entre prévu et observé : {num(events.pearson)}. Erreur quadratique moyenne : {num(events.mse.noEventEffect, 3)} sans aucun effet, {num(events.mse.gainFittedLeaveOneEventOut, 3)} avec effets (en laissant chaque événement de côté), soit environ {pct(1 - events.mse.gainFittedLeaveOneEventOut / events.mse.noEventEffect)} de mieux. L’effet moyen prévu, avant gain, est de {num(events.meanAbsPredicted)} point, le mouvement moyen observé de {num(events.meanAbsObserved)} point.</p>
          <div className="method-table"><table>
            <thead><tr><th>Type</th><th>Bon signe</th><th>Prévu (avant gain), points</th><th>Observé, points</th></tr></thead>
            <tbody>
              {byType().map(([type, found]) => (
                <tr key={type}><th>{TYPES[type] ?? type}</th><td>{found.right} / {found.total}</td><td>{num(found.predicted / found.total)}</td><td>{num(found.observed / found.total)}</td></tr>
              ))}
            </tbody>
          </table></div>

          <h3>Ce que cela a changé dans le modèle</h3>
          <ul>
            <li><strong>Les annonces peuvent déplaire.</strong> La première version traitait toute proposition et déclaration comme une bonne nouvelle : 1 signe juste sur 13. Les versions mal reçues ont été ajoutées <em>après</em> ce constat ; l’amélioration est donc en partie ajustée sur ces mêmes événements. La part de mauvaise réception (50 %) reste une hypothèse : les données excluent surtout « jamais ».</li>
            <li><strong>Les effets bruts sont trop grands.</strong> Un premier générateur, testé sur 39 événements de 2022, donnait un gain de 0,51, une corrélation de 0,24 et le bon signe 32 fois sur 51 ; 23 fois sur 27 quand l’effet prévu dépassait un demi-point. Ses contrôles neutres ne bougeaient pas plus de 0,01 point.</li>
            <li><strong>Cibler des publics n’a pas amélioré l’ajustement</strong> (corrélation 0,16 avant et après). Le gain est passé de 0,42 à 0,65 parce que les profils hors cible ne réagissent plus qu’à moitié.</li>
            <li><strong>L’effacement des effets n’est pas identifiable.</strong> En 2022 les événements se suivent tous les deux ou trois jours ; aucun décalage propre ne peut être estimé.</li>
            <li><strong>Les changements de générateur n’ont pas amélioré le test 1.</strong> L’ancien obtenait 1,76 et 2,93 de CRPS, l’actuel 1,75 et 2,97. Deux élections ne distinguent pas de tels écarts.</li>
          </ul>

          <h3>Rejouer 2017 et 2022 avec événements</h3>
          <p>La même expérience, avec la règle sans noms, est visible dans les <Link href="/scenarios/trajectoires">trajectoires</Link>. Elle n’est <em>pas</em> un test indépendant, le gain ayant été ajusté sur ces années. La <Link href="/scenarios/?annee=2017">page des résultats</Link> montre aussi un second départ, 7 semaines avant le premier tour ; le tableau ci-dessous garde le premier.</p>
          <div className="method-table"><table>
            <thead><tr><th>Élection</th><th>Vainqueur réel</th><th>Sa fréquence</th><th>Vainqueur le plus fréquent</th></tr></thead>
            <tbody>
              {([["2017", e2017], ["2022", e2022]] as const).map(([year, run]) => (
                <tr key={year}>
                  <th>{year}</th><td>{(run.names as Record<string, string>)[run.observed.winner]}</td>
                  <td>{pct((run.winners.find((item) => item.candidate === run.observed.winner)?.count ?? 0) / run.provenance.paths)}</td>
                  <td>{(run.names as Record<string, string>)[run.winners[0].candidate]} ({pct(run.winners[0].count / run.provenance.paths)})</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </section>

        <section id="s9">
          <h2>9. Limites</h2>
          <ul>
            <li>Aucune précision prédictive n’est démontrée. Deux élections ne repèrent que les échecs grossiers.</li>
            <li>Les réactions viennent d’un modèle de langage, pas d’électeurs. Entraîné après 2022, il connaît l’issue de cette campagne.</li>
            <li>Les sondages passés mêlent toutes les causes : le test 2 ne mesure pas un effet causal. Les événements de 2022 ont été classés à la main à partir de leurs titres.</li>
            <li>Pas d’élan propre ni de corrélation entre candidats d’un même bloc.</li>
            <li>Le contenu des annonces n’est pas généré ; leur réception et l’issue des débats sont tirées au sort.</li>
            <li>Un petit candidat gagne presque autant de points qu’un grand après un événement favorable, alors que les pertes croissent avec la taille.</li>
          </ul>
          <p className="rounds-navigation"><Link href="/scenarios">Voir les résultats →</Link><Link href="/scenarios/trajectoires">Explorer les trajectoires →</Link></p>
        </section>
      </main>
    </>
  );
}
