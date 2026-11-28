"""
NeuroAtlas - headless reference implementation of the brain network model.

The model is a delayed firing-rate network. Each node i is a population with a
firing rate r_i in [0, 1]:

    tau_i * dr_i/dt = -r_i + g( sum_j w_ji * r_j(t - d_ji) + I_i(t) - k * mean(r) )

where g is a normalised sigmoid, k*mean(r) is a shared inhibitory pool that stops
activity from igniting the whole network, w_ji is the connection weight (negative =
inhibitory), d_ji is a conduction delay in milliseconds and I_i(t) is external
drive. "Lesioning" a region clamps its nodes to zero.

The JavaScript version in js/model.js implements exactly the same equations,
so results here and in the browser should match.

Usage:
    python python/brain_model.py                 # run every case file
    python python/brain_model.py --scenario snake --lesion amygdala --plot out.png
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

DT = 2.0          # integration step, ms
SLOPE = 7.0       # sigmoid steepness
THETA = 0.5       # sigmoid midpoint
GLOBAL_INHIB = 0.5  # shared inhibitory pool: drive -= GLOBAL_INHIB * mean(rate)

DATA_FILE = Path(__file__).resolve().parent.parent / "data" / "brain_model.json"


def load_model(path: Path | str = DATA_FILE) -> dict:
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-x))


_BASE = _sigmoid(-SLOPE * THETA)


def activation(x: float) -> float:
    """Normalised sigmoid: 0 at zero input, saturating at 1."""
    return max(0.0, (_sigmoid(SLOPE * (x - THETA)) - _BASE) / (1.0 - _BASE))


def simulate(model: dict, inputs: list[dict], lesions=(), duration: float = 800.0) -> dict:
    """Run one simulation.

    inputs   : [{"node": id, "amp": float, "start": ms, "end": ms}, ...]
    lesions  : iterable of region ids (or node ids) to silence
    returns  : {"t": [...], "nodes": {node_id: [rates]}}
    """
    nodes = model["nodes"]
    ids = [n["id"] for n in nodes]
    index = {nid: i for i, nid in enumerate(ids)}
    lesions = set(lesions)
    dead = [(n["id"] in lesions) or (n["region"] in lesions) for n in nodes]

    incoming = [[] for _ in nodes]
    for src, dst, w, delay in model["edges"]:
        incoming[index[dst]].append((index[src], w, max(1, round(delay / DT))))

    steps = int(duration / DT) + 1
    rates = [[0.0] * len(nodes) for _ in range(steps)]

    for t in range(1, steps):
        now = t * DT
        prev = rates[t - 1]
        cur = rates[t]
        pool = GLOBAL_INHIB * sum(prev) / len(prev)
        for i, node in enumerate(nodes):
            if dead[i]:
                continue
            drive = -pool
            for spec in inputs:
                if spec["node"] == node["id"] and spec["start"] <= now < spec["end"]:
                    drive += spec["amp"]
            for src, w, d in incoming[i]:
                tt = t - d
                if tt >= 0:
                    drive += w * rates[tt][src]
            cur[i] = prev[i] + (DT / node["tau"]) * (activation(drive) - prev[i])

    return {
        "t": [k * DT for k in range(steps)],
        "nodes": {nid: [rates[k][i] for k in range(steps)] for nid, i in index.items()},
    }


def region_activity(result: dict, model: dict, region: str) -> list[float]:
    members = [n["id"] for n in model["nodes"] if n["region"] == region]
    series = [result["nodes"][m] for m in members]
    return [max(vals) for vals in zip(*series)]


def readout(result: dict, spec: dict) -> float:
    """Peak of the mean activity of the readout's nodes."""
    series = [result["nodes"][n] for n in spec["nodes"]]
    mean = [sum(vals) / len(vals) for vals in zip(*series)]
    return max(mean)


def run_scenario(model: dict, scenario_id: str, lesions=()) -> dict:
    sc = next(s for s in model["scenarios"] if s["id"] == scenario_id)
    res = simulate(model, sc["inputs"], lesions, sc["duration"])
    res["readouts"] = {r["id"]: readout(res, r) for r in sc["readouts"]}
    return res


def run_case(model: dict, case_id: str) -> list[dict]:
    case = next(c for c in model["cases"] if c["id"] == case_id)
    rows = []
    for test in case["tests"]:
        sc = next(s for s in model["scenarios"] if s["id"] == test["scenario"])
        label = next(r["label"] for r in sc["readouts"] if r["id"] == test["readout"])
        healthy = run_scenario(model, sc["id"])["readouts"][test["readout"]]
        lesioned = run_scenario(model, sc["id"], case["lesion"])["readouts"][test["readout"]]
        rows.append({"scenario": sc["title"], "label": label, "healthy": healthy, "lesioned": lesioned})
    return rows


def plot(model: dict, scenario_id: str, lesions, out: str) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    sc = next(s for s in model["scenarios"] if s["id"] == scenario_id)
    res = run_scenario(model, scenario_id, lesions)
    fig, ax = plt.subplots(figsize=(9, 4.2), facecolor="#070b14")
    ax.set_facecolor("#0d1424")
    for nid in sc["watch"]:
        ax.plot(res["t"], res["nodes"][nid], label=nid, linewidth=2)
    ax.set_xlabel("time (ms)", color="#9fb2d4")
    ax.set_ylabel("firing rate (0-1)", color="#9fb2d4")
    title = sc["title"] + (f"  |  lesion: {', '.join(lesions)}" if lesions else "")
    ax.set_title(title, color="#e8eefc")
    ax.tick_params(colors="#9fb2d4")
    for spine in ax.spines.values():
        spine.set_color("#26324d")
    ax.legend(facecolor="#0d1424", edgecolor="#26324d", labelcolor="#e8eefc")
    fig.tight_layout()
    fig.savefig(out, dpi=160)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--scenario", help="scenario id to run")
    parser.add_argument("--lesion", action="append", default=[], help="region id to lesion (repeatable)")
    parser.add_argument("--plot", help="save a PNG of the watched nodes (needs matplotlib)")
    args = parser.parse_args()

    model = load_model()
    if args.scenario:
        res = run_scenario(model, args.scenario, args.lesion)
        for k, v in res["readouts"].items():
            print(f"{k:<14}{v:5.2f}  " + "#" * int(v * 40))
        if args.plot:
            plot(model, args.scenario, args.lesion, args.plot)
            print("saved", args.plot)
        return

    for case in model["cases"]:
        if not case["tests"]:
            continue
        print(f"\n{case['name']}  -  lesion: {', '.join(case['lesion']) or 'none'}")
        for row in run_case(model, case["id"]):
            print(f"  {row['label']:<38} healthy {row['healthy']:.2f}   lesioned {row['lesioned']:.2f}")


if __name__ == "__main__":
    main()
