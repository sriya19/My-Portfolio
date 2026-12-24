"""Build the data file for the Mindcube browser demo.

Embeds each dataset record, places the records in 3D so that similar
datasets sit together, groups them into topics and writes ../catalog.json.

Usage:
    python fetch_catalog.py       # once, to download the public records
    python build_data.py --model-dir ../../shared/models/gte-small
"""
from __future__ import annotations

import argparse
import base64
import json
import re
from collections import Counter
from pathlib import Path

import numpy as np
import umap
from sklearn.cluster import KMeans

from embed import Embedder

HERE = Path(__file__).parent
SUGGESTED = [
    "teenagers feeling sad or hopeless",
    "deaths from drug overdose",
    "anxiety and depression during the pandemic",
    "people who cannot afford to see a doctor",
    "heavy drinking among adults",
    "suicide rates by state",
    "trouble sleeping",
    "smoking and vaping in schools",
]
STOP = set("the of and in for by to a an on with at from data dataset datasets united states state states us u s national among "
           "adults adult age aged years year percent percentage prevalence estimates estimate rates rate number counts count system "
           "survey surveillance cdc nchs provisional selected weekly monthly annual report reported table indicators indicator health "
           "2010 2011 2012 2013 2014 2015 2016 2017 2018 2019 2020 2021 2022 2023 2024 2025 through all based level county counties".split())


# Readable names for the topics the clustering finds, matched on a telltale word.
FRIENDLY = {
    "places": "Local health estimates (PLACES)",
    "nhis": "Health surveys and access to care",
    "tobacco": "Tobacco policy and use",
    "behavioral": "Behavioral risk surveys",
    "overdose": "Overdose, injury and deaths",
    "driving": "Alcohol and driving",
    "reproductive": "Assisted reproduction",
    "covid": "COVID-19 and respiratory illness",
}


def topic_label(names: list[str], everyone: Counter, total: int) -> str:
    """Two or three words that are much more common in this group than overall."""
    local = Counter(w for name in names for w in set(re.findall(r"[a-z]+", name.lower())) if w not in STOP and len(w) > 2)
    scored = sorted(local, key=lambda w: -(local[w] / len(names)) * np.log(total / everyone[w]))
    auto = ", ".join(scored[:3])
    return next((label for word, label in FRIENDLY.items() if word in scored[:4]), auto)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--model-dir", required=True)
    parser.add_argument("--topics", type=int, default=8)
    args = parser.parse_args()

    records = json.loads((HERE / "catalog_raw.json").read_text())
    for r in records:      # plain punctuation only, to match the rest of the site
        for key in ("name", "description"):
            r[key] = r[key].replace("\u2014", ", ").replace("\u2013", "-").replace("\u00a0", " ")
    embedder = Embedder(args.model_dir, max_tokens=200)
    vectors = embedder.embed([f"{r['name']}. {r['description']}" for r in records])
    queries = embedder.embed(SUGGESTED)

    # 3D positions: UMAP keeps neighbours close, so similar datasets cluster.
    xyz = umap.UMAP(n_components=3, n_neighbors=15, min_dist=0.6, spread=1.6, metric="cosine", random_state=7).fit_transform(vectors)
    # Scale by the middle 90% of each axis, so one far-off group cannot squash the rest.
    low, high = np.percentile(xyz, [5, 95], axis=0)
    xyz = np.clip((xyz - (low + high) / 2) / ((high - low) / 2), -1.5, 1.5) / 1.5

    groups = KMeans(n_clusters=args.topics, n_init=10, random_state=7).fit_predict(vectors)
    everyone = Counter(w for r in records for w in set(re.findall(r"[a-z]+", r["name"].lower())))
    topics = []
    for g in range(args.topics):
        members = np.flatnonzero(groups == g)
        topics.append(dict(id=g, label=topic_label([records[i]["name"] for i in members], everyone, len(records)),
                           size=int(len(members)), center=[round(float(v), 3) for v in xyz[members].mean(axis=0)]))

    scale = float(127 / max(np.abs(vectors).max(), np.abs(queries).max()))
    pack = lambda m: base64.b64encode(np.clip(np.round(m * scale), -127, 127).astype(np.int8).tobytes()).decode()
    out = dict(
        source="Public dataset records from data.cdc.gov, fetched through the Socrata discovery API. Metadata only.",
        model=dict(name=embedder.name, dim=int(vectors.shape[1]), scale=scale),
        topics=topics,
        records=[dict(id=r["id"], name=r["name"], text=r["description"][:900], category=r["category"], tags=r["tags"][:5],
                      updated=r["updated"], url=r["url"], topic=int(groups[i]), xyz=[round(float(v), 3) for v in xyz[i]])
                 for i, r in enumerate(records)],
        vectors=pack(vectors),
        suggested=[dict(q=q) for q in SUGGESTED],
        suggested_vectors=pack(queries),
    )
    (HERE.parent / "catalog.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print(f"{len(records)} records, {args.topics} topics, {(HERE.parent / 'catalog.json').stat().st_size / 1024:.0f} KB")
    for t in topics:
        print(f"  topic {t['id']}: {t['size']:3d} datasets  [{t['label']}]")


if __name__ == "__main__":
    main()
