"""Generate synthetic card payments with a small share of fraud.

Every customer, merchant and transaction here is made up by this script.
Nothing is copied from a real dataset. The same seed always gives the same file.

Usage:
    python src/generate_data.py --out data/transactions.csv
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd

# category: (typical amount in USD, spread, share of normal spending)
CATEGORIES = {
    "grocery": (38, 0.55, 0.22),
    "restaurants": (27, 0.60, 0.15),
    "transport": (12, 0.70, 0.12),
    "online_services": (22, 0.90, 0.09),
    "fuel": (41, 0.35, 0.08),
    "fashion": (64, 0.80, 0.08),
    "home": (85, 0.90, 0.06),
    "entertainment": (34, 0.70, 0.06),
    "health": (55, 0.80, 0.05),
    "electronics": (180, 0.90, 0.04),
    "travel": (320, 0.80, 0.03),
    "other": (30, 1.00, 0.02),
}
CAT_NAMES = list(CATEGORIES)
AGE_BANDS = ["18-25", "26-35", "36-45", "46-55", "56-65", "66+"]
START = pd.Timestamp("2025-01-01")


def build_world(rng: np.random.Generator, n_customers: int, n_merchants: int, n_zips: int):
    base_share = np.array([CATEGORIES[c][2] for c in CAT_NAMES])
    customers = pd.DataFrame({
        "customer_id": [f"C{i:05d}" for i in range(n_customers)],
        "zip": rng.integers(0, n_zips, n_customers),
        "age_band": rng.choice(AGE_BANDS, n_customers, p=[0.14, 0.24, 0.22, 0.18, 0.13, 0.09]),
        "spend_scale": rng.lognormal(0.0, 0.35, n_customers),
        "rate_per_day": rng.gamma(2.2, 0.25, n_customers),
        "peak_hour": np.clip(rng.normal(14.5, 3.0, n_customers), 8, 21),
    })
    prefs = rng.dirichlet(base_share * 18 + 0.2, n_customers)
    merchants = pd.DataFrame({
        "merchant_id": [f"M{i:04d}" for i in range(n_merchants)],
        "category": rng.choice(CAT_NAMES, n_merchants, p=base_share / base_share.sum()),
        "zip": rng.integers(0, n_zips, n_merchants),
    })
    by_cat = {c: merchants.index[merchants.category == c].to_numpy() for c in CAT_NAMES}
    by_cat_zip = {(c, z): merchants.index[(merchants.category == c) & (merchants.zip == z)].to_numpy()
                  for c in CAT_NAMES for z in range(n_zips)}
    return customers, prefs, merchants, by_cat, by_cat_zip


def amount_for(rng, category: str, scale: float, boost: float = 1.0) -> float:
    median, sigma, _ = CATEGORIES[category]
    return float(np.round(max(0.5, rng.lognormal(np.log(median * scale * boost), sigma)), 2))


def generate(seed: int = 7, n_customers: int = 3000, n_merchants: int = 520, n_zips: int = 40,
             days: int = 180, fraud_share: float = 0.011) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    customers, prefs, merchants, by_cat, by_cat_zip = build_world(rng, n_customers, n_merchants, n_zips)
    m_cat = merchants.category.to_numpy()
    m_zip = merchants.zip.to_numpy()
    rows: list[tuple] = []  # (seconds, customer index, merchant index, amount, is_fraud)

    def pick_merchant(category: str, zip_code: int, local: bool) -> int:
        if local:
            pool = by_cat_zip[(category, zip_code)]
            if len(pool):
                return int(rng.choice(pool))
        return int(rng.choice(by_cat[category]))

    usual: list[np.ndarray] = []
    for ci in range(n_customers):
        c = customers.iloc[ci]
        # A dozen places this customer goes back to.
        cats = rng.choice(len(CAT_NAMES), 12, p=prefs[ci])
        mine = np.array([pick_merchant(CAT_NAMES[k], c.zip, rng.random() < 0.85) for k in cats])
        usual.append(mine)
        n = rng.poisson(c.rate_per_day * days)
        if n == 0:
            continue
        day = rng.integers(0, days, n)
        hour = np.clip(rng.normal(c.peak_hour, 3.6, n), 0, 23.99)
        late = rng.random(n) < 0.03          # a few honest night-time purchases
        hour[late] = rng.uniform(0, 6, late.sum())
        secs = (day * 86400 + hour * 3600).astype(np.int64)
        for s in secs:
            if rng.random() < 0.86:
                mi = int(rng.choice(mine))
            else:                               # trying somewhere new
                k = rng.choice(len(CAT_NAMES), p=prefs[ci])
                mi = pick_merchant(CAT_NAMES[k], c.zip, rng.random() < 0.8)
            rows.append((int(s), ci, mi, amount_for(rng, m_cat[mi], c.spend_scale), 0))

        # Honest behaviour that looks unusual, so the model cannot be perfect.
        for _ in range(rng.poisson(0.9)):       # a shopping spree
            s0 = int(rng.integers(0, days)) * 86400 + int(rng.uniform(10, 19) * 3600)
            for j in range(rng.integers(3, 7)):
                cat = rng.choice(["fashion", "electronics", "home", "restaurants"])
                mi = pick_merchant(cat, c.zip, rng.random() < 0.6)
                rows.append((s0 + j * int(rng.uniform(600, 2400)), ci, mi, amount_for(rng, cat, c.spend_scale, rng.uniform(1.2, 3.0)), 0))
        for _ in range(rng.poisson(0.5)):       # a trip away from home
            s0 = int(rng.integers(0, days - 4)) * 86400
            away = int(rng.integers(0, n_zips))
            for j in range(rng.integers(3, 9)):
                cat = rng.choice(["travel", "restaurants", "transport", "fuel", "entertainment"], p=[0.2, 0.35, 0.2, 0.1, 0.15])
                mi = pick_merchant(cat, away, True)
                rows.append((s0 + int(rng.uniform(0, 4 * 86400)), ci, mi, amount_for(rng, cat, c.spend_scale, rng.uniform(1.0, 1.8)), 0))

    # Fraud arrives in short episodes on a stolen card.
    target = int(len(rows) * fraud_share / (1 - fraud_share))
    made = 0
    while made < target:
        ci = int(rng.integers(0, n_customers))
        c = customers.iloc[ci]
        night = rng.random() < 0.4
        s = int(rng.integers(1, days)) * 86400 + int((rng.uniform(0, 5.5) if night else rng.uniform(6, 23.5)) * 3600)
        away = int(rng.integers(0, n_zips))
        kind = rng.random()
        if kind < 0.5:      # test the card with tiny amounts, then cash out
            for _ in range(rng.integers(1, 3)):
                mi = pick_merchant("online_services", away, False)
                rows.append((s, ci, mi, float(np.round(rng.uniform(0.8, 5.0), 2)), 1)); made += 1
                s += int(rng.exponential(420)) + 30
            for _ in range(rng.integers(1, 5)):
                cat = rng.choice(["electronics", "fashion", "travel", "home"], p=[0.45, 0.25, 0.15, 0.15])
                mi = pick_merchant(cat, away, rng.random() < 0.8)
                rows.append((s, ci, mi, amount_for(rng, cat, c.spend_scale, rng.uniform(1.5, 5.0)), 1)); made += 1
                s += int(rng.exponential(700)) + 60
        elif kind < 0.75:   # one large purchase
            cat = rng.choice(["electronics", "travel", "fashion"], p=[0.5, 0.3, 0.2])
            mi = pick_merchant(cat, away, rng.random() < 0.8)
            rows.append((s, ci, mi, amount_for(rng, cat, c.spend_scale, rng.uniform(2.0, 7.0)), 1)); made += 1
        else:               # quiet skimming: ordinary amounts, hours apart, hard to spot
            for _ in range(rng.integers(2, 7)):
                cat = rng.choice(["fuel", "restaurants", "grocery", "transport"])
                local = rng.random() < 0.35
                mi = pick_merchant(cat, int(c.zip) if local else away, True)
                rows.append((s, ci, mi, amount_for(rng, cat, c.spend_scale, rng.uniform(0.9, 2.2)), 1)); made += 1
                s += int(rng.exponential(5 * 3600)) + 900

    frame = pd.DataFrame(rows, columns=["secs", "ci", "mi", "amount", "is_fraud"])
    frame = frame[frame.secs < days * 86400].sort_values(["secs", "ci"], kind="stable").reset_index(drop=True)
    out = pd.DataFrame({
        "txn_id": [f"T{i:07d}" for i in range(len(frame))],
        "ts": (START + pd.to_timedelta(frame.secs, unit="s")).dt.strftime("%Y-%m-%d %H:%M:%S"),
        "customer_id": customers.customer_id.to_numpy()[frame.ci],
        "age_band": customers.age_band.to_numpy()[frame.ci],
        "customer_zip": customers.zip.to_numpy()[frame.ci],
        "merchant_id": merchants.merchant_id.to_numpy()[frame.mi],
        "category": m_cat[frame.mi],
        "merchant_zip": m_zip[frame.mi],
        "amount": frame.amount.to_numpy(),
        "is_fraud": frame.is_fraud.to_numpy(),
    })
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--out", default="data/transactions.csv")
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--customers", type=int, default=3000)
    parser.add_argument("--days", type=int, default=180)
    args = parser.parse_args()
    df = generate(seed=args.seed, n_customers=args.customers, days=args.days)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(args.out, index=False)
    print(f"{len(df):,} transactions, {df.is_fraud.sum():,} fraud ({df.is_fraud.mean():.2%}), "
          f"{df.customer_id.nunique():,} customers, {df.merchant_id.nunique():,} merchants -> {args.out}")
