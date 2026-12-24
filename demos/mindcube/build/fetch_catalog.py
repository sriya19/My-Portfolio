"""Fetch public dataset records from the CDC open data catalog (data.cdc.gov).

Uses the public Socrata discovery API. No key is needed. The records are
metadata only: names, descriptions, categories and links.

Usage:
    python fetch_catalog.py            # writes catalog_raw.json
"""
from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://api.us.socrata.com/api/catalog/v1"
QUERIES = [
    "mental health", "depression", "anxiety", "suicide", "drug overdose", "opioid", "substance use", "alcohol",
    "behavioral risk", "youth risk behavior", "psychological distress", "stress", "sleep", "loneliness",
    "disability", "chronic disease indicators", "health care access", "emergency department visits", "tobacco", "household pulse survey",
]


def fetch(query: str, limit: int = 100) -> list[dict]:
    params = urllib.parse.urlencode({"domains": "data.cdc.gov", "search_context": "data.cdc.gov", "q": query, "only": "datasets", "limit": limit})
    request = urllib.request.Request(f"{API}?{params}", headers={"User-Agent": "portfolio-demo-builder"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)["results"]


def main() -> None:
    seen: dict[str, dict] = {}
    for query in QUERIES:
        results = fetch(query)
        new = 0
        for item in results:
            r = item["resource"]
            if r["id"] in seen or not (r.get("description") or "").strip():
                continue
            seen[r["id"]] = dict(
                id=r["id"], name=r["name"].strip(), description=" ".join(r["description"].split()),
                category=item.get("classification", {}).get("domain_category") or "Uncategorized",
                tags=item.get("classification", {}).get("domain_tags", [])[:8],
                updated=(r.get("updatedAt") or "")[:10], columns=(r.get("columns_name") or [])[:12],
                url=item.get("permalink") or item.get("link"), found_by=query,
            )
            new += 1
        print(f"{query:28s} {len(results):3d} results, {new:3d} new")
        time.sleep(0.4)
    records = sorted(seen.values(), key=lambda r: r["name"].lower())
    Path(__file__).with_name("catalog_raw.json").write_text(json.dumps(records, indent=1) + "\n")
    print(f"{len(records)} dataset records saved")


if __name__ == "__main__":
    main()
