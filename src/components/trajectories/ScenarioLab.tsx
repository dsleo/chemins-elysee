"use client";

import { useMemo, useState } from "react";
import "./scenario-lab.css";
import { RecordedScenarioLab } from "./RecordedScenarioLab";

type Choice = "claire" | "malik" | "ines" | "abstention" | "other";
type Matrix = Record<Choice, Record<Choice, number>>;
type Preset = "zero" | "favorable" | "unfavorable" | "custom";
type WithdrawalRow = Partial<Record<Choice, number>>;
type SavedScenario = { name: string; matrix: Matrix; reach: Record<Choice, number>; withdrawalRow: WithdrawalRow; postWithdrawalResponse: boolean };

const CHOICES: Choice[] = ["claire", "malik", "ines", "abstention", "other"];
const CANDIDATES: Choice[] = ["claire", "malik", "ines"];
const DEPARTING: Choice = "ines";
const WITHDRAWAL_DESTINATIONS: Choice[] = ["claire", "malik", "abstention", "other"];
const LABELS: Record<Choice, string> = {
  claire: "Claire Martin", malik: "Malik Benali", ines: "Inès Laurent",
  abstention: "Abstention", other: "Autre",
};
const INITIAL: Record<Choice, number> = {
  claire: 0.34, malik: 0.27, ines: 0.16, abstention: 0.11, other: 0.12,
};
const PATH = [
  { week: 0, title: "Point de départ", note: "Électorat fictif, part des inscrits" },
  { week: 1, title: "Prise de position", note: "Réponse choisie par l’analyste" },
  { week: 2, title: "Retrait d’Inès Laurent", note: "Transfert structurel appliqué une fois" },
  { week: 3, title: "Semaine sans événement", note: "Les parts restent stables" },
];

function identity(): Matrix {
  return Object.fromEntries(CHOICES.map((source) => [source,
    Object.fromEntries(CHOICES.map((destination) => [destination, Number(source === destination)])),
  ])) as Matrix;
}

function favorable(beneficiary: Choice): Matrix {
  const matrix = identity();
  for (const source of CANDIDATES) {
    if (source === beneficiary) continue;
    matrix[source][source] = 0.99;
    matrix[source][beneficiary] = 0.01;
  }
  return matrix;
}

function unfavorable(affected: Choice): Matrix {
  const matrix = identity();
  const others = CANDIDATES.filter((choice) => choice !== affected);
  const mass = others.reduce((sum, choice) => sum + INITIAL[choice], 0);
  matrix[affected] = Object.fromEntries(CHOICES.map((destination) => [destination, 0])) as Matrix[Choice];
  matrix[affected][affected] = 0.99;
  for (const destination of others) matrix[affected][destination] = 0.01 * INITIAL[destination] / mass;
  return matrix;
}

function apply(shares: Record<Choice, number>, matrix: Matrix, reach: Record<Choice, number>) {
  const result = Object.fromEntries(CHOICES.map((destination) => [destination, 0])) as Record<Choice, number>;
  const contributions: { source: Choice; destination: Choice; amount: number }[] = [];
  for (const source of CHOICES) {
    for (const destination of CHOICES) {
      const effective = (1 - reach[source]) * Number(source === destination) + reach[source] * matrix[source][destination];
      const amount = shares[source] * effective;
      result[destination] += amount;
      if (source !== destination && amount > 0) contributions.push({ source, destination, amount });
    }
  }
  return { shares: result, contributions: contributions.sort((a, b) => b.amount - a.amount) };
}

function rowIssues(matrix: Matrix, reach: Record<Choice, number>, postWithdrawalResponse = false) {
  const matrixIssues = CHOICES.flatMap((source) => {
    const values = CHOICES.map((choice) => matrix[source][choice]);
    const invalid = values.some((value) => !Number.isFinite(value) || value < 0 || value > 1);
    const total = values.reduce((sum, value) => sum + value, 0);
    return invalid ? [`${LABELS[source]} : chaque valeur doit être comprise entre 0 et 100 %.`]
      : Math.abs(total - 1) > 1e-10 ? [`${LABELS[source]} : la ligne totalise ${(total * 100).toFixed(2)} %, au lieu de 100 %.`]
        : [];
  });
  const reachIssues = CHOICES.flatMap((source) => {
    const value = reach[source];
    return !Number.isFinite(value) || value < 0 || value > 1
      ? [`Portée de ${LABELS[source]} : indiquez une valeur entre 0 et 100 %.`]
      : [];
  });
  const postWithdrawalIssues = postWithdrawalResponse ? [
    ...CHOICES.flatMap((source) => {
      if (source !== DEPARTING) {
        return matrix[source][DEPARTING] !== 0
          ? [`Réponse après retrait : ${LABELS[source]} ne peut pas transférer vers Inès Laurent.`]
          : [];
      }
      return CHOICES.flatMap((destination) =>
        matrix[source][destination] !== Number(source === destination)
          ? ["Après le retrait, la ligne d’Inès doit rester une identité inactive."]
          : [],
      );
    }),
    reach[DEPARTING] !== 0 ? ["Après le retrait, la portée du groupe d’Inès doit être nulle."] : [],
  ].flat() : [];
  return [...matrixIssues, ...reachIssues, ...postWithdrawalIssues];
}

function initialWithdrawalRow(): WithdrawalRow {
  const total = WITHDRAWAL_DESTINATIONS.reduce((sum, choice) => sum + INITIAL[choice], 0);
  return Object.fromEntries(WITHDRAWAL_DESTINATIONS.map((choice) => [choice, INITIAL[choice] / total]));
}

function structuralRowIssues(row: WithdrawalRow) {
  const values = WITHDRAWAL_DESTINATIONS.map((choice) => row[choice]);
  if (values.some((value) => value === undefined || !Number.isFinite(value) || value < 0 || value > 1)) {
    return ["La ligne de retrait doit contenir des valeurs comprises entre 0 et 100 %."];
  }
  const total = values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  return Math.abs(total - 1) > 1e-10 ? [`La ligne de retrait totalise ${(total * 100).toFixed(2)} %, au lieu de 100 %.`] : [];
}

function simulate(matrix: Matrix, reach: Record<Choice, number>, withdrawalRow: WithdrawalRow, postWithdrawalResponse = false) {
  const weeks = [INITIAL];
  const response = apply(INITIAL, matrix, reach);
  const beforeWithdrawal = response.shares;
  const departingShare = beforeWithdrawal[DEPARTING];
  const afterWithdrawal = { ...beforeWithdrawal };
  const structuralFlows = WITHDRAWAL_DESTINATIONS.map((destination) => ({
    source: DEPARTING,
    destination,
    amount: departingShare * (withdrawalRow[destination] ?? 0),
    kind: "retrait" as const,
  })).filter((flow) => flow.amount > 0);
  for (const destination of WITHDRAWAL_DESTINATIONS) {
    afterWithdrawal[destination] += departingShare * (withdrawalRow[destination] ?? 0);
  }
  afterWithdrawal[DEPARTING] = 0;
  let postWithdrawalFlows: { source: Choice; destination: Choice; amount: number; kind: "réponse après retrait" }[] = [];
  if (postWithdrawalResponse) {
    const responseAfterWithdrawal = apply(afterWithdrawal, matrix, reach);
    postWithdrawalFlows = responseAfterWithdrawal.contributions
      .filter((flow) => flow.source !== DEPARTING && flow.destination !== DEPARTING)
      .map((flow) => ({ ...flow, kind: "réponse après retrait" }));
    Object.assign(afterWithdrawal, responseAfterWithdrawal.shares);
  }
  weeks.push(beforeWithdrawal, afterWithdrawal, afterWithdrawal);
  const ordinaryFlows = response.contributions.map((flow) => ({ ...flow, kind: "persuasion" as const }));
  return { weeks, flows: [...ordinaryFlows, ...structuralFlows, ...postWithdrawalFlows].sort((a, b) => b.amount - a.amount) };
}

const formatShare = (value: number) => `${(value * 100).toFixed(1)} %`;
const pp = (value: number) => `${value > 0 ? "+" : ""}${(value * 100).toFixed(1)} pt`;

export function ScenarioLab() {
  const [preset, setPreset] = useState<Preset>("zero");
  const [beneficiary, setBeneficiary] = useState<Choice>("malik");
  const [affected, setAffected] = useState<Choice>("claire");
  const [matrix, setMatrix] = useState<Matrix>(identity);
  const [reach, setReach] = useState<Record<Choice, number>>(() => Object.fromEntries(CHOICES.map((choice) => [choice, 0])) as Record<Choice, number>);
  const [withdrawalRow, setWithdrawalRow] = useState<WithdrawalRow>(initialWithdrawalRow);
  const [savedMatrix, setSavedMatrix] = useState<Matrix>(identity);
  const [savedReach, setSavedReach] = useState<Record<Choice, number>>(reach);
  const [savedWithdrawalRow, setSavedWithdrawalRow] = useState<WithdrawalRow>(initialWithdrawalRow);
  const [postWithdrawalResponse, setPostWithdrawalResponse] = useState(false);
  const [savedPostWithdrawalResponse, setSavedPostWithdrawalResponse] = useState(false);
  const [scenarioName, setScenarioName] = useState("");
  const [savedNames, setSavedNames] = useState<string[]>([]);
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>([]);
  const [saveMessage, setSaveMessage] = useState("");
  const [applied, setApplied] = useState(false);
  const issues = useMemo(() => rowIssues(matrix, reach, postWithdrawalResponse), [matrix, reach, postWithdrawalResponse]);
  const withdrawalIssues = useMemo(() => structuralRowIssues(withdrawalRow), [withdrawalRow]);
  const zeroReach = useMemo(() => Object.fromEntries(CHOICES.map((choice) => [choice, 0])) as Record<Choice, number>, []);
  const baseSimulation = useMemo(() => simulate(identity(), zeroReach, savedWithdrawalRow), [zeroReach, savedWithdrawalRow]);
  const scenarioSimulation = useMemo(() => simulate(savedMatrix, savedReach, savedWithdrawalRow, savedPostWithdrawalResponse), [savedMatrix, savedReach, savedWithdrawalRow, savedPostWithdrawalResponse]);
  const baseSeries = baseSimulation.weeks;
  const scenarioSeries = scenarioSimulation.weeks;
  const flows = scenarioSimulation.flows;

  function choosePreset(next: Preset) {
    setPreset(next);
    if (next === "custom") {
      setApplied(false);
      return;
    }
    const nextMatrix = next === "zero" ? identity()
      : next === "favorable" ? favorable(beneficiary)
        : next === "unfavorable" ? unfavorable(affected) : matrix;
    setMatrix(nextMatrix);
    const nextReach = Object.fromEntries(CHOICES.map((choice) => [choice, next === "zero" ? 0 : choice === "abstention" || choice === "other" ? 0 : 1])) as Record<Choice, number>;
    setReach(nextReach);
    setApplied(false);
  }

  function updateCell(source: Choice, destination: Choice, raw: string) {
    const value = Number(raw);
    setMatrix((current) => ({ ...current, [source]: { ...current[source], [destination]: Number.isFinite(value) ? value / 100 : Number.NaN } }));
    setPreset("custom");
    setApplied(false);
  }

  function updateReach(source: Choice, raw: string) {
    const value = Number(raw);
    setReach((current) => ({ ...current, [source]: Number.isFinite(value) ? value / 100 : Number.NaN }));
    setPreset("custom");
    setApplied(false);
  }

  function reset() {
    setPreset("zero");
    setMatrix(identity());
    const zero = Object.fromEntries(CHOICES.map((choice) => [choice, 0])) as Record<Choice, number>;
    setReach(zero);
    setSavedMatrix(identity());
    setSavedReach(zero);
    setWithdrawalRow(initialWithdrawalRow());
    setSavedWithdrawalRow(initialWithdrawalRow());
    setPostWithdrawalResponse(false);
    setSavedPostWithdrawalResponse(false);
    setApplied(false);
    setSaveMessage("");
  }

  function applyScenario() {
    if (issues.length || withdrawalIssues.length) return;
    setSavedMatrix(matrix);
    setSavedReach(reach);
    setSavedWithdrawalRow(withdrawalRow);
    setSavedPostWithdrawalResponse(postWithdrawalResponse);
    setApplied(true);
  }

  function saveNamedScenario() {
    const name = scenarioName.trim();
    if (!name || issues.length || withdrawalIssues.length) return;
    setSavedMatrix(matrix);
    setSavedReach(reach);
    setSavedWithdrawalRow(withdrawalRow);
    setSavedPostWithdrawalResponse(postWithdrawalResponse);
    setApplied(true);
    setSavedNames((current) => [...current.filter((saved) => saved !== name), name]);
    setSavedScenarios((current) => [
      ...current.filter((saved) => saved.name !== name),
      { name, matrix: structuredClone(matrix), reach: { ...reach }, withdrawalRow: { ...withdrawalRow }, postWithdrawalResponse },
    ]);
    setSaveMessage(`« ${name} » est enregistré dans cette session.`);
  }

  function restoreScenario(saved: SavedScenario) {
    setMatrix(structuredClone(saved.matrix));
    setReach({ ...saved.reach });
    setWithdrawalRow({ ...saved.withdrawalRow });
    setPostWithdrawalResponse(saved.postWithdrawalResponse);
    setPreset("custom");
    setSavedMatrix(structuredClone(saved.matrix));
    setSavedReach({ ...saved.reach });
    setSavedWithdrawalRow({ ...saved.withdrawalRow });
    setSavedPostWithdrawalResponse(saved.postWithdrawalResponse);
    setApplied(true);
    setSaveMessage(`« ${saved.name} » est rechargé.`);
  }

  return (
    <main className="scenario-lab" id="contenu">
      <header className="scenario-masthead">
        <p className="scenario-kicker">Laboratoire de trajectoires <span>·</span> exploration conditionnelle</p>
        <h1>Changer une hypothèse.<br /><em>Rejouer le même chemin.</em></h1>
        <p className="scenario-intro">Explorez un parcours fictif et voyez ce que ses hypothèses permettent — ou ne permettent pas — de comparer.</p>
        <div className="scenario-boundary" role="note">
          <strong>Une lecture conditionnelle</strong>
          <span>Les événements et leur portée sont des hypothèses. Les réponses manquantes restent indisponibles. Aucun résultat de cette page n’est une estimation validée de l’opinion.</span>
        </div>
      </header>

      <RecordedScenarioLab />

      <div className="sandbox-intro">
        <p className="scenario-kicker">Atelier distinct · données fictives</p>
        <h2>Expérimenter une matrice</h2>
        <p>Cette démonstration autonome utilise un autre électorat fictif et des transferts saisis ici. Elle ne modifie pas le parcours de référence ci-dessus et ne consulte pas les réponses du moteur.</p>
      </div>
      <section className="scenario-path" aria-labelledby="path-heading">
        <div className="scenario-section-heading">
          <p className="scenario-kicker">01 / Le chemin est fixé</p>
          <h2 id="path-heading">Un parcours, quatre semaines</h2>
          <p>La comparaison conserve le même électorat, les mêmes événements et le même ordre.</p>
        </div>
        <ol className="scenario-timeline">
          {PATH.map((item, index) => <li key={item.week} className={index === 1 || index === 2 ? "has-event" : "quiet-week"}>
            <span className="timeline-week">Semaine {item.week}</span>
            <strong>{item.title}</strong>
            <span>{item.note}</span>
          </li>)}
        </ol>
      </section>

      <section className="scenario-workbench" aria-labelledby="matrix-heading">
        <div className="scenario-section-heading">
          <p className="scenario-kicker">02 / Contrôle de scénario</p>
          <h2 id="matrix-heading">Matrice de transfert</h2>
          <p>Chaque ligne suit les personnes selon leur choix avant l’événement. Les colonnes indiquent leur destination.</p>
        </div>

        <div className="matrix-toolbar">
          <label className="preset-field">Point de départ
            <select value={preset} onChange={(event) => choosePreset(event.target.value as Preset)}>
              <option value="zero">Zéro persuasion</option>
              <option value="favorable">Favorable à une candidature · 1 %</option>
              <option value="unfavorable">Défavorable à une candidature · 1 %</option>
              <option value="custom">Matrice personnalisée</option>
            </select>
          </label>
          {preset === "favorable" && <label className="preset-field">Candidature favorisée
            <select value={beneficiary} onChange={(event) => { setBeneficiary(event.target.value as Choice); setMatrix(favorable(event.target.value as Choice)); setApplied(false); }}>
              {CANDIDATES.map((choice) => <option value={choice} key={choice}>{LABELS[choice]}</option>)}
            </select>
          </label>}
          {preset === "unfavorable" && <label className="preset-field">Candidature affectée
            <select value={affected} onChange={(event) => { setAffected(event.target.value as Choice); setMatrix(unfavorable(event.target.value as Choice)); setApplied(false); }}>
              {CANDIDATES.map((choice) => <option value={choice} key={choice}>{LABELS[choice]}</option>)}
            </select>
          </label>}
          <button type="button" className="scenario-reset" onClick={reset}>Réinitialiser</button>
        </div>

        {(preset === "favorable" || preset === "unfavorable") && <p className="preset-explanation">Hypothèse illustrative : 1 % des groupes concernés change de choix une seule fois. La portée est indiquée par groupe ci-dessous.</p>}

        <div className="matrix-scroll" role="region" aria-label="Éditeur de matrice de transfert" tabIndex={0}>
          <table className="transfer-matrix">
            <caption>Probabilité de destination conditionnelle au choix avant événement, en pourcentage</caption>
            <thead><tr><th scope="col">Choix précédent <span>· portée</span></th>{CHOICES.map((choice) => <th scope="col" key={choice}>{LABELS[choice]}</th>)}<th scope="col">Total</th></tr></thead>
            <tbody>{CHOICES.map((source) => {
              const total = CHOICES.reduce((sum, destination) => sum + matrix[source][destination], 0);
              return <tr key={source}>
                <th scope="row"><span className="choice-name">{LABELS[source]}</span><label className="reach-control">Portée <input aria-label={`Portée pour ${LABELS[source]}`} type="number" min="0" max="100" step="1" value={Number.isFinite(reach[source]) ? (reach[source] * 100).toFixed(0) : ""} onChange={(event) => updateReach(source, event.target.value)} /> %</label></th>
                {CHOICES.map((destination) => <td key={destination}><input aria-label={`${LABELS[source]} vers ${LABELS[destination]}`} type="number" min="0" max="100" step="0.01" value={Number.isFinite(matrix[source][destination]) ? (matrix[source][destination] * 100).toFixed(2) : ""} onChange={(event) => updateCell(source, destination, event.target.value)} /></td>)}
                <td className={Math.abs(total - 1) > 1e-10 ? "row-total is-invalid" : "row-total"}>{(total * 100).toFixed(2)} %</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <section className="withdrawal-editor" aria-labelledby="withdrawal-heading">
          <div className="withdrawal-heading">
            <p className="scenario-kicker">Événement structurel · semaine 2</p>
            <h3 id="withdrawal-heading">Retrait d’Inès Laurent</h3>
            <p>Cette ligne distincte route sa part une fois, avant toute réponse ordinaire explicitement sélectionnée pour cet événement.</p>
          </div>
          <div className="withdrawal-row">
            <div className="withdrawal-source"><strong>Inès Laurent</strong><span>Choix retiré</span></div>
            {WITHDRAWAL_DESTINATIONS.map((destination) => <label key={destination} className="withdrawal-cell">{LABELS[destination]}
              <span><input aria-label={`Part transférée d’Inès Laurent vers ${LABELS[destination]}`} type="number" min="0" max="100" step="0.01" value={Number.isFinite(withdrawalRow[destination]) ? ((withdrawalRow[destination] ?? 0) * 100).toFixed(2) : ""} onChange={(event) => {
                const value = Number(event.target.value);
                setWithdrawalRow((current) => ({ ...current, [destination]: Number.isFinite(value) ? value / 100 : Number.NaN }));
                setApplied(false);
              }} /> %</span>
            </label>)}
            <div className={withdrawalIssues.length ? "withdrawal-total is-invalid" : "withdrawal-total"}>Total<strong>{(100 * WITHDRAWAL_DESTINATIONS.reduce((sum, choice) => sum + (withdrawalRow[choice] ?? 0), 0)).toFixed(2)} %</strong></div>
          </div>
          <p className="withdrawal-default">Valeur initiale neutre : proportionnelle aux parts de Claire, Malik, abstention et autre juste avant le retrait dans le parcours zéro persuasion. Aucune part n’est envoyée vers Inès après le retrait.</p>
          {withdrawalIssues.length > 0 && <p className="withdrawal-error" role="alert">{withdrawalIssues.join(" ")}</p>}
          <label className="post-withdrawal-toggle">
            <input type="checkbox" checked={postWithdrawalResponse} onChange={(event) => { setPostWithdrawalResponse(event.target.checked); setApplied(false); }} />
            Appliquer aussi la matrice ordinaire après ce retrait
          </label>
          <p className="post-withdrawal-note">Option désactivée par défaut. Si elle est activée, le transfert structurel s’applique d’abord ; la matrice ordinaire intervient ensuite sur les choix encore actifs. La candidature retirée doit rester inactive dans ses lignes et destinations.</p>
        </section>

        <div className="matrix-footer">
          <p>Le choix de l’événement n’active aucune réponse par lui-même. Une portée nulle correspond à une réponse non sélectionnée.</p>
          <button type="button" className="scenario-apply" onClick={applyScenario} disabled={issues.length > 0 || withdrawalIssues.length > 0}>
            Appliquer au parcours
          </button>
        </div>
        {issues.length > 0 && <div className="matrix-errors" role="alert" aria-live="polite"><strong>Corrigez la matrice avant de l’appliquer.</strong><ul>{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul></div>}
        {applied && <p className="scenario-status" role="status">Matrice appliquée à l’événement de la semaine 1. Le chemin reste identique.</p>}
        <div className="scenario-save">
          <label htmlFor="scenario-name">Nommer cette variante</label>
          <input id="scenario-name" type="text" maxLength={60} value={scenarioName} onChange={(event) => { setScenarioName(event.target.value); setSaveMessage(""); }} placeholder="Ex. Transfert prudent" />
          <button type="button" onClick={saveNamedScenario} disabled={!scenarioName.trim() || issues.length > 0 || withdrawalIssues.length > 0}>Enregistrer</button>
          {savedNames.length > 0 && <span className="saved-count">{savedNames.length} variante{savedNames.length > 1 ? "s" : ""} enregistrée{savedNames.length > 1 ? "s" : ""}</span>}
          {saveMessage && <span className="save-message" role="status">{saveMessage}</span>}
          {savedScenarios.length > 0 && <ul className="saved-scenarios" aria-label="Variantes enregistrées">{savedScenarios.map((saved) => <li key={saved.name}><span>{saved.name}</span><button type="button" onClick={() => restoreScenario(saved)}>Recharger</button></li>)}</ul>}
        </div>
      </section>

      <section className="scenario-results" aria-labelledby="results-heading">
        <div className="scenario-section-heading">
          <p className="scenario-kicker">03 / Lecture côte à côte</p>
          <h2 id="results-heading">Ce qui change dans les parts</h2>
          <p>La base conserve le retrait et sa ligne structurelle. La variante ajoute la matrice de la semaine 1. Parts des inscrits.</p>
        </div>
        <div className="result-legend"><span><i className="legend-base" />Zéro persuasion</span><span><i className="legend-scenario" />Variante appliquée</span></div>
        <div className="share-table-wrap" role="region" aria-label="Comparaison hebdomadaire des parts" tabIndex={0}>
          <table className="share-table">
            <caption>Parts de choix enregistrées chaque semaine, en pourcentage des inscrits</caption>
            <thead><tr><th scope="col">Semaine</th><th scope="col">Choix</th><th scope="col">Zéro persuasion</th><th scope="col">Variante</th><th scope="col">Écart</th></tr></thead>
            <tbody>{PATH.flatMap((item, index) => CHOICES.map((choice) => {
              const delta = scenarioSeries[index][choice] - baseSeries[index][choice];
              return <tr key={`${item.week}-${choice}`} className={index > 0 && choice === "claire" ? "week-break" : undefined}>
                {choice === "claire" && <th scope="rowgroup" rowSpan={CHOICES.length}>Semaine {item.week}<small>{item.title}</small></th>}
                <th scope="row">{LABELS[choice]}</th><td>{formatShare(baseSeries[index][choice])}</td><td>{formatShare(scenarioSeries[index][choice])}</td><td className={delta > 1e-9 ? "delta-up" : delta < -1e-9 ? "delta-down" : "delta-flat"}>{pp(delta)}</td>
              </tr>;
            }))}</tbody>
          </table>
        </div>
        <div className="flow-note">
          <div><p className="scenario-kicker">Mouvements du parcours</p><h3>Transferts visibles par origine</h3></div>
          <ul>{flows.length ? flows.slice(0, 6).map((flow) => <li key={`${flow.kind}-${flow.source}-${flow.destination}`}><span><small>{flow.kind === "retrait" ? "Retrait" : "Réponse"}</small> {LABELS[flow.source]} <b>→</b> {LABELS[flow.destination]}</span><strong>{formatShare(flow.amount)}</strong></li>) : <li><span>Aucun transfert sélectionné</span><strong>0,0 %</strong></li>}</ul>
        </div>
        <p className="scenario-footnote">La semaine sans événement ne déplace pas les choix. La comparaison décrit une sensibilité du modèle sous les hypothèses affichées ; elle n’attribue pas un effet aux électeurs réels.</p>
      </section>
    </main>
  );
}
