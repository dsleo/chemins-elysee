# Les chemins de l’Élysée

Des milliers de campagnes présidentielles fictives, jouées jusqu’au second tour, pour 2027 et, à titre de test, pour 2017 et 2022. **Ni un sondage, ni une prévision.** Site statique en français : le navigateur ne contient aucune clé et ne lance aucun modèle.

| Page | Contenu |
| --- | --- |
| [`/`](src/app/page.tsx) | résultats des deux tours, par année |
| [`/trajectoires`](src/app/trajectoires/page.tsx) | parcours simulés, événements et reports modifiables |
| [`/methode`](src/app/methode/page.tsx) | méthode, tests et limites |

## Démarrer

```sh
npm ci
npm run data:collect       # sondages Sondax et événements ; ELECTION_API_KEY dans .env
npm run dev
```

Recalculer les scénarios 2027 avec les derniers sondages :

```sh
python3 -m scripts.trajectories.poll_inputs_2027
npm run scenario:two-round
```

`npm run build` exporte le site dans `out/`, `npm start` le sert sur http://127.0.0.1:4173.

## Organisation

- `scripts/trajectories/`, `configs/trajectories/`, `data/trajectories/` : moteur de simulation, réglages, entrées et résultats.
- `docs/trajectories/` : modèle, tests et décisions. Commencer par le [guide de revue](docs/trajectories/reviewer-start-here.md).
- `pipeline/radar/`, `src/lib/radar/` : estimateur de réponses synthétiques, **copié** de [dsleo/obsv](https://github.com/dsleo/obsv) (Voix de synthèse), d’où ce projet est issu. Les deux copies évoluent séparément.
- `data/radar/` (non versionné, environ 2 Go) : profils synthétiques, construits dans dsleo/obsv ou récupérés par `npm run data:fetch-index`. Inutiles pour le site et pour recalculer les scénarios ; requis seulement pour produire de nouvelles réponses.

## Vérification

```sh
npm run typecheck
npm test
python3 tests/run_trajectories.py
npm run build && npm run smoke && npm run test:browser
```

Les tests qui dépendent de données non versionnées sont ignorés quand elles manquent.

## Publication

`.github/workflows/pages.yml` recalcule les scénarios chaque jour et publie sur GitHub Pages. À régler dans le dépôt : Pages (source « GitHub Actions »), le secret `ELECTION_API_KEY`, et les variables `SITE_PUBLIC`, `SITE_URL`, `SITE_PUBLISHER`, `SITE_CONTACT_EMAIL`. Tant que `SITE_PUBLIC` ne vaut pas `true`, le site demande à ne pas être indexé.

## Génération d’événements de campagne

Pour le périmètre, la configuration reproductible et les limites de la simulation synthétique 2027, commencer par le [guide v1 du moteur](docs/trajectories/v1.md). Ce moteur produit des scénarios conditionnels, pas une prévision électorale.

Le générateur événementiel campagne échantillonne des comptes et des types à la semaine. Le runner couplé applique chaque événement puis transmet les parts d'opinion au callback qui choisit les prochaines opportunités; les lois de taux et de mélange des types restent celles fournies pour le parcours. Commencer par les trois guides : [ontologie](docs/trajectories/event-ontology.html), [contraintes](docs/trajectories/logic-constraints-review.html), [échantillonnage et ajustement](docs/trajectories/probabilistic-sampling-review.html).

```sh
npm run demo:events          # quatre semaines fictives, sans appel externe
npm run demo:events -- --json # paramètres hebdomadaires et trace détaillée
npm run test:trajectories
```

Le taux et le mélange de types de la démonstration sont des paramètres provisoires, pas des estimations validées d'incidence. Le générateur d'événements reste inchangé. L'adaptateur du parcours enregistre une intensité d'impact (`zero`, `ordinary`, `high`, `extreme`) pour chaque événement, avec un défaut explicite `ordinary`. Le moteur backend cherche ensuite une réponse pré-calculée par type d'ontologie et intensité, puis par famille et intensité uniquement si cette cellule parent a été calculée. Les lots appariés v1 et matched v2 fournissent maintenant des réponses synthétiques pour les cellules modélisées. Elles restent anonymes et ne portent pas de correspondance exacte avec les acteurs, les cibles et le contexte des événements générés. Le runner strict les laisse donc indisponibles pour ces événements; les contrôles et les scénarios appariés ne sont pas des réponses d’électeurs observées. Les transferts de voix restent réservés aux retraits structurels de candidat. Voir [l'architecture](docs/trajectories/architecture.md), [le plan](docs/trajectories/opinion-engine-implementation-plan.md) et [l'état du benchmark](docs/trajectories/historical-benchmark-work-status-2026-12-12.md).

Ce n’est ni une prévision ni une estimation validée ; voir [le modèle](docs/trajectories/two-round-exploratory-ensemble.md) et [son test sur 2017 et 2022](docs/trajectories/ensemble-backtest.md). Le runner backend peut également rejouer un parcours :

```sh
npm run demo:scenario -- --seed 7 --weeks 4
npm run demo:coupled-scenario -- --seed 7 --weeks 4
npm run demo:coupled-scenario -- --seed 7 --weeks 4 --compare-zero
npm run scenario:impact-catalog-check
npm run scenario:impact-evaluation-readiness
```

`demo:scenario` rejoue un parcours déjà généré afin de comparer ses impacts au scénario zéro. `demo:coupled-scenario` génère un parcours et applique chaque transition d'opinion avant la prochaine demande d'options. Le runner `run_coupled_path_pair` relance aussi un comparateur à persuasion nulle avec les mêmes graines; si l'éligibilité des événements dépend des opinions, il signale la divergence des parcours.

La collecte des réponses appariées utilise l'estimateur interne avec les [75 vignettes rédigées](data/trajectories/impact-library/impact-stimuli-2027-v1.json). Les catégories seules produisent des réponses identiques au contrôle; les critères d'intensité de l'inventaire sont des règles de transfert illustratives et ne doivent pas servir de stimuli. Le runner exclut les 12 cellules structurelles, gérées par la matrice de transfert. Il appelle ensuite le modèle une fois par cellule/répétition si l'échantillon tient dans un lot. Les résultats restent des hypothèses générées par modèle sur un échantillon synthétique à poids égaux. Le choix `other` est absent de l'estimateur, donc le runtime réduit les deltas de candidats/abstention par `1 - otherShare` et suppose que ce groupe ne bouge pas. Le roster 2027 est seulement un roster de travail tiré des candidats présents dans les sondages, pas le bulletin officiel.

```sh
npm run scenario:impact-generate-batch -- --stimuli data/trajectories/impact-library/impact-stimuli-2027-v1.json --dry-run
npm run scenario:impact-generate-batch -- --stimuli data/trajectories/impact-library/impact-stimuli-2027-v1.json \
  --n 24 --repetitions 1 --batch 24 --concurrency 4 \
  --output data/trajectories/impact-library/paired-opinion-batch-v1.json
npm run scenario:impact-precompute -- \
  --input data/trajectories/impact-library/paired-opinion-batch-v1.json \
  --output data/trajectories/impact-library/precomputed-impact-v2.json
```

Les lots et bibliothèques sont déjà générés. Les [20 parcours conditionnels v1](data/trajectories/runs/fr-2027-conditional-v1/summary.json) et leur [audit v1](data/trajectories/impact-library/impact-audit-2027-v1.json) restent des archives historiques. Sur 75 cellules v1, 74 donnent une réponse identique au contrôle. Le batch matched v2 explore des scénarios avec contrôle apparié et acteur/cible, mais n’établit pas de réponse d’électeurs ni ne fournit les correspondances exactes requises par le runtime. Le [guide 2027](docs/trajectories/2027-conditional-run.md) décrit les hypothèses et la commande pour produire de nouveaux parcours dans un nouveau dossier.

Le [baseline 2027](data/trajectories/impact-library/registered-baseline-2027-v1.json) conserve les 12 candidats et utilise la configuration large d'Elabe. La [source et les hypothèses de conversion](data/trajectories/impact-library/registered-baseline-2027-polls-v1.json) détaillent le reliquat et le calcul des inscrits à partir d'indicateurs Ipsos. L'abstention et la conversion sont des hypothèses de scénario. Pour reconstruire le fichier, utiliser `scenario:baseline-2027` avec le fichier de sondages comme entrée.

Les impacts ordinaires ne s’appliquent qu’avec une cellule appariée et un contexte exact compatible; sinon l’événement reste `impact_unavailable`. Le transfert de voix est utilisé séparément pour les retraits structurels.

La commande peut se concentrer sur un événement généré ou traiter tout le parcours :

```sh
npm run demo:scenario -- --seed 7 --weeks 4 --event-id occurrence:ID --output /tmp/scenario.json
npm run demo:scenario -- --replay-record /tmp/scenario.json
```

Pour appliquer un cas à un événement synthétique, créez un fichier de correspondance à partir de [`obsv-impact-matches-template.json`](data/trajectories/obsv-impact-matches-template.json), enregistrez le `occurrenceId`, le `caseId`, un motif détaillé, le relecteur et l'horodatage, puis passez `--impact-matches`. La correspondance doit être défendable au niveau de l'événement; catégorie seule ne suffit pas. La démo utilise des parts synthétiques, pas un sondage. Un parcours réel doit aussi partager exactement l'univers de choix du cas.

Le run JSON conserve le chemin, le vecteur de départ, l'identité du cas source, la décision de correspondance et son motif, le delta agrégé ou la raison d'indisponibilité, les empreintes/version du catalogue, les transitions structurelles et la provenance du générateur. Le replay utilise ces entrées enregistrées. Un événement ordinaire applique une variation agrégée `p_après = p_avant + delta`; elle n'identifie pas de flux entre choix antérieurs. Seul le retrait d'un candidat utilise une ligne de transfert structurelle. Les résultats `obsv` sont des réponses synthétiques exploratoires, pas des mesures d'électeurs ni des prévisions.

L'évaluateur compare des scénarios gelés aux sondages ultérieurs, contre zéro impact et persistance. Il exige les mêmes dénominateurs et univers de choix, des dates d'événement entre les fenêtres terrain et un catalogue disponible avant le sondage initial. Les archives actuelles ne remplissent pas ces conditions; aucun score n'est calculé. Voir le [guide de correspondance des cas](docs/trajectories/obsv-impact-matching.md) et le [contrat d'évaluation](docs/trajectories/opinion-impact-evaluation.md).

`npm run scenario:impact-coverage` vérifie l’ancien inventaire de matrices illustratives; ses 112 cas ne sont pas 112 impacts `obsv` pré-calculés. La grille `obsv` actuelle contient 247 contrastes globaux exploratoires dans 13 catégories brutes, sans validation empirique.

## Guide de revue

Le [guide de revue des trajectoires](docs/trajectories/reviewer-start-here.md) présente l’ordre de lecture, les chemins reproductibles, les artefacts agent-assistés et les limites de chaque expérience.

## Simuler des parcours à partir de l’historique

La calibration provisoire de la fenêtre française 2017 alimente maintenant une commande reproductible qui génère 20 semaines d’événements, compare les distributions simulées aux 49 annotations de cette même fenêtre, et conserve une trace JSON par graine :

```sh
npm run data:simulate-france-2017-paths -- \
  --paths 100 --seed 2027 --parameter-mode posterior \
  --output data/trajectories/runs/france-2017-path-experiment-<run-id>
```

Un [exemple de 20 chemins](data/trajectories/runs/france-2017-path-experiment-2026-12-16-v3/summary.json) est déjà enregistré. C’est une comparaison de développement en échantillon, basée sur une liste d’événements incomplète. Le rejeu des règles sur les 49 événements de la fenêtre est décrit dans le [bilan historique](docs/trajectories/historical-pipeline-evaluation.md). Il n’existe pas encore de baseline d’opinion enregistrée pour 2017, donc cette expérience simule les événements et les états de campagne, pas l’évolution historique des intentions de vote.

Pour générer un chemin conditionnel 2027 et examiner les événements/états avec les impacts inconnus conservés comme indisponibles, ajouter `--allow-unavailable` au runner et utiliser un nouveau dossier de sortie. L’exemple [1 chemin 2027](data/trajectories/runs/fr-2027-incomplete-diagnostic-2026-12-16/summary.json) a généré 44 événements, dont 38 sans impact contextuel compatible. Aucun impact non nul n’a été appliqué. Ce diagnostic permet d’exercer le générateur, les transitions structurelles et les enregistrements du chemin.

Les scénarios hypothétiques conçus avec l’aide des agents sont dans [l’artefact de réglage 2027](data/trajectories/impact-library/agent-tuning-2026-12-16/README.md). Ils règlent les rôles, détails et niveaux de visibilité. Ils ne contiennent aucun delta d’opinion et ne sont pas un pré-calcul d’impacts.

## Impact response quality

The 2027 batch has technical coverage, but 74 of 75 modeled cells match control. See [Impact diagnostics and next steps](docs/trajectories/impact-response-diagnostics-and-next-steps.md) for the intensity breakdown and validation plan.
