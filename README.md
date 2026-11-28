# NeuroAtlas · a computational model of the brain

An interactive, clickable model of the brain built around **_Cognitive Neuroscience: The Biology of the Mind_ (5th ed.)** by Michael S. Gazzaniga, Richard B. Ivry and George R. Mangun.

Click any region to read what the book says about it, send a stimulus through a working network model, then **lesion** a region and watch what breaks, the way the field's famous patients (H.M., S.M., "Tan", P.T. and others) revealed what each part of the brain is for.

![Model screenshot](docs/screenshot-model.png)

## Features

| | |
|---|---|
| **Glass-brain atlas** | 22 clickable regions plus 2 white-matter tracts on a stylised lateral view. Filter by chapter (1 to 14) or by system (perception, attention, action, memory, emotion, language, control, social). |
| **Region inspector** | For each region: what it does, what the book says (patients, experiments), what happens when it breaks, and its connections. |
| **Network simulation** | 13 stimuli (meet a face, hear a word and say it, a curvy shape on the path, reach for a cup, a loud bang, Stroop...). Live activity glows on the brain, flows along pathways and plots over time. |
| **Lesion lab** | 11 case files with healthy-versus-lesioned readouts: Broca's "Tan", P.T., D.F. and G.S., neglect, MPTP/Parkinson's, H.M., S.M., W.R., M.R. and Phineas Gage, blindsight, split-brain. |
| **Poke it** | Select a region and press **Stimulate** (Delgado's remote-control button) to see where the activity travels. |
| **Neuron lab** | Hodgkin-Huxley action potential (with TTX and TEA blockers), a Hebbian synapse, a split-brain and interpreter demo, and a neglect demo (line bisection and clock drawing). |
| **Chapter index** | The main features of all 14 chapters of _Cognitive Neuroscience: The Biology of the Mind_, 5th ed. |

## Run it

No build step and no dependencies. Open `index.html` in a browser, or serve the folder:

```bash
python -m http.server 8000     # then visit http://localhost:8000
```

## How the model works

Each region is a population with a firing rate `r` in [0, 1]:

```
τ · dr/dt = −r + g( Σ w · r(t − d) + I(t) − k · mean(r) )
```

`w` is connection strength (negative = inhibitory), `d` is a conduction delay (ms), `I` is the external stimulus, `g` is a normalised sigmoid, and the last term is a shared inhibitory pool that keeps activity from igniting the whole network. A **lesion** clamps a region to zero.

Because delays are modelled, the book's **fast low road and slow high road** to the amygdala emerge on their own: the amygdala spikes first, then prefrontal cortex arrives and quietens it. Lesion the prefrontal cortex and the fear response persists.

> This is a **teaching model**, not a research tool. Anatomy is schematic, one node stands for a whole region, and weights are chosen to illustrate the book's claims, not fitted to data.

### Python reference implementation

`python/brain_model.py` runs exactly the same equations headless (pure Python, no dependencies):

```bash
python python/brain_model.py                                   # every case file, healthy vs lesioned
python python/brain_model.py --scenario snake --lesion pfc --plot snake.png   # needs matplotlib
python -m unittest discover python                             # dissociation tests
node scripts/parity_check.js                                   # JS engine output, for comparison
```

## Project structure

```
index.html                 page markup
css/style.css              design system + components
js/
  data.js                  generated from data/brain_model.json (do not edit)
  model.js                 network engine
  brain-view.js            SVG glass-brain renderer
  app.js                   inspector, simulation dock, lesion lab, indexes
  lab.js                   Hodgkin-Huxley, Hebb, split-brain, neglect labs
  hero.js                  animated network background
data/brain_model.json      single source of truth: regions, chapters, network, scenarios, cases
python/                    reference model + tests
scripts/build_data.py      regenerates js/data.js after editing the JSON
.github/workflows/pages.yml  tests + deploys to GitHub Pages
```

### Editing content

Everything (region text, chapter summaries, connections, scenarios, case files) lives in `data/brain_model.json`. After editing:

```bash
python scripts/build_data.py
```

## Deploy on GitHub Pages

Push to `main`, then in the repository go to **Settings → Pages → Build and deployment → Source: GitHub Actions**. The included workflow runs the tests and publishes the site.

## Credits and disclaimer

NeuroAtlas is an independent educational project inspired by _Cognitive Neuroscience: The Biology of the Mind_ (5th ed.) by Gazzaniga, Ivry and Mangun. It is not affiliated with or endorsed by the authors or publisher, and contains none of the book's text or figures. Descriptions are paraphrased summaries; for the real science, read the book. Illustrations are original and schematic.

Licensed under the MIT licence (see `LICENSE`).
