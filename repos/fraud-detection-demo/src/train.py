"""Train and evaluate the fraud models, then export one for the browser demo.

- Split by time: the first 70% of days train the model, the next 15% choose the
  threshold, the last 15% are the test. Nothing from a later day is used earlier.
- Three models with class weights: logistic regression, random forest and
  gradient boosting.
- Fraud is rare, so the report leads with precision, recall and PR-AUC.
  Accuracy is listed last and is not a useful number here.

Usage:
    python src/train.py --features data/features.parquet
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, average_precision_score, precision_recall_curve,
                             precision_score, recall_score, roc_auc_score)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from scipy.special import expit
from sklearn.utils.class_weight import compute_sample_weight

FEATURES = [
    "log_amount", "amount_vs_usual", "amount_z", "hour", "is_night",
    "txn_1h", "txn_24h", "log_amount_24h", "tiny_1h", "hours_since_prev",
    "new_merchant", "new_category", "zip_mismatch", "away_share_prior",
    "cust_txn_prior", "category_risk",
]
LABELS = {
    "log_amount": "Size of the payment",
    "amount_vs_usual": "Amount against this customer's usual",
    "amount_z": "Amount against this customer's range",
    "hour": "Hour of the day",
    "is_night": "Time of day",
    "txn_1h": "Payments in the last hour",
    "txn_24h": "Payments in the last 24 hours",
    "log_amount_24h": "Money spent in the last 24 hours",
    "tiny_1h": "Tiny payments in the last hour",
    "hours_since_prev": "Time since the previous payment",
    "new_merchant": "Merchant history",
    "new_category": "Category history",
    "zip_mismatch": "Merchant location",
    "away_share_prior": "Share of past payments away from home",
    "cust_txn_prior": "Length of the customer's history",
    "category_risk": "Category fraud rate in the training period",
}


def time_split(df: pd.DataFrame):
    day = (df.ts - df.ts.min()).dt.days
    last = int(day.max())
    train_end, valid_end = int(last * 0.70), int(last * 0.85)
    return df[day <= train_end], df[(day > train_end) & (day <= valid_end)], df[day > valid_end], (train_end, valid_end, last)


def add_category_risk(train: pd.DataFrame, others: list[pd.DataFrame], prior_weight: int = 200):
    """Fraud rate per category, learned from the training period only."""
    base = train.is_fraud.mean()
    stats = train.groupby("category").is_fraud.agg(["sum", "count"])
    risk = ((stats["sum"] + prior_weight * base) / (stats["count"] + prior_weight)).to_dict()
    out = []
    for part in [train, *others]:
        part = part.copy()
        part["category_risk"] = part.category.map(risk).fillna(base)
        out.append(part)
    return out, risk, base


def report(y, score, threshold):
    flagged = score >= threshold
    return {
        "precision": round(float(precision_score(y, flagged, zero_division=0)), 4),
        "recall": round(float(recall_score(y, flagged)), 4),
        "pr_auc": round(float(average_precision_score(y, score)), 4),
        "roc_auc": round(float(roc_auc_score(y, score)), 4),
        "alerts_per_1000": round(float(flagged.mean() * 1000), 2),
        "threshold": round(float(threshold), 4),
        "accuracy": round(float(accuracy_score(y, flagged)), 4),
    }


def best_f1_threshold(y, score):
    precision, recall, thresholds = precision_recall_curve(y, score)
    f1 = 2 * precision[:-1] * recall[:-1] / np.clip(precision[:-1] + recall[:-1], 1e-9, None)
    return float(thresholds[int(np.argmax(f1))])


def export_boosting(model: GradientBoostingClassifier, X_sample: np.ndarray, prior_shift: float) -> dict:
    """Trees as plain arrays, with a value on every node so the browser can show
    how much each feature moved the score along the path."""
    init = float(model._raw_predict_init(X_sample[:1])[0, 0]) - prior_shift
    trees = []
    for est in model.estimators_[:, 0]:
        t = est.tree_
        value = t.value[:, 0, 0].astype(float).copy()
        weight = t.weighted_n_node_samples
        for node in range(t.node_count - 1, -1, -1):     # children always have a higher index
            left, right = t.children_left[node], t.children_right[node]
            if left != -1:
                value[node] = (value[left] * weight[left] + value[right] * weight[right]) / (weight[left] + weight[right])
        trees.append({
            "f": [int(v) for v in t.feature],
            "t": [float(v) for v in t.threshold],      # full precision: scikit-learn compares 32-bit values against these
            "l": [int(v) for v in t.children_left],
            "r": [int(v) for v in t.children_right],
            "v": [round(float(v), 6) for v in value],
        })
    return {"init": init, "learning_rate": float(model.learning_rate), "trees": trees}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--features", default="data/features.parquet")
    parser.add_argument("--results", default="results")
    parser.add_argument("--export", default="export")
    args = parser.parse_args()

    df = pd.read_parquet(args.features).sort_values(["ts", "txn_id"]).reset_index(drop=True)
    train, valid, test, cuts = time_split(df)
    (train, valid, test), risk, base_rate = add_category_risk(train, [valid, test])
    Xtr, ytr = train[FEATURES].to_numpy(float), train.is_fraud.to_numpy()
    Xva, yva = valid[FEATURES].to_numpy(float), valid.is_fraud.to_numpy()
    Xte, yte = test[FEATURES].to_numpy(float), test.is_fraud.to_numpy()
    print(f"train {len(train):,} rows ({ytr.mean():.2%} fraud) | valid {len(valid):,} ({yva.mean():.2%}) | test {len(test):,} ({yte.mean():.2%})")

    models = {
        "logistic_regression": make_pipeline(StandardScaler(), LogisticRegression(class_weight="balanced", max_iter=2000)),
        "random_forest": RandomForestClassifier(n_estimators=300, max_depth=14, min_samples_leaf=10,
                                                class_weight="balanced_subsample", n_jobs=-1, random_state=0),
        "gradient_boosting": GradientBoostingClassifier(n_estimators=250, max_depth=3, learning_rate=0.08,
                                                        subsample=0.8, random_state=0),
    }
    prior_shift = float(np.log((1 - ytr.mean()) / ytr.mean()))
    results, scores = {}, {}
    for name, model in models.items():
        if name == "gradient_boosting":   # this estimator takes class weights as sample weights
            model.fit(Xtr, ytr, sample_weight=compute_sample_weight("balanced", ytr))
        else:
            model.fit(Xtr, ytr)
        if name == "gradient_boosting":
            # Class weights make the model behave as if half of all payments were fraud.
            # Shifting the log-odds back by the real odds gives scores that read as probabilities.
            va, te = expit(model.decision_function(Xva) - prior_shift), expit(model.decision_function(Xte) - prior_shift)
        else:
            va, te = model.predict_proba(Xva)[:, 1], model.predict_proba(Xte)[:, 1]
        threshold = best_f1_threshold(yva, va)          # chosen on validation, never on test
        results[name] = {"validation": report(yva, va, threshold), "test": report(yte, te, threshold)}
        scores[name] = te
        r = results[name]["test"]
        print(f"{name:20s} test: precision {r['precision']:.3f}  recall {r['recall']:.3f}  PR-AUC {r['pr_auc']:.3f}  alerts/1000 {r['alerts_per_1000']:.1f}")

    Path(args.results).mkdir(parents=True, exist_ok=True)
    Path(args.export).mkdir(parents=True, exist_ok=True)
    summary = {
        "data": {"rows": int(len(df)), "fraud_share": round(float(df.is_fraud.mean()), 5),
                 "train_rows": int(len(train)), "validation_rows": int(len(valid)), "test_rows": int(len(test)),
                 "test_fraud": int(yte.sum()), "split": f"days 0-{cuts[0]} train, {cuts[0] + 1}-{cuts[1]} validation, {cuts[1] + 1}-{cuts[2]} test"},
        "note": "Thresholds are chosen on the validation period for the best F1 and then applied to the test period.",
        "models": results,
    }
    Path(args.results, "metrics.json").write_text(json.dumps(summary, indent=2) + "\n")

    # Precision and recall curves on the test period, thinned for plotting.
    curves = []
    for name, te in scores.items():
        precision, recall, _ = precision_recall_curve(yte, te)
        keep = np.unique(np.linspace(0, len(precision) - 1, 200).astype(int))
        curves += [{"model": name, "recall": round(float(recall[i]), 4), "precision": round(float(precision[i]), 4)} for i in keep]
    pd.DataFrame(curves).to_csv(Path(args.results, "pr_curve.csv"), index=False)

    # ----- Browser export: the gradient boosting model, a threshold table and a stream.
    gb = models["gradient_boosting"]
    te = scores["gradient_boosting"]
    table = []
    for threshold in np.round(np.arange(0.01, 0.985, 0.01), 2):
        flagged = te >= threshold
        table.append({"t": float(threshold), "tp": int((flagged & (yte == 1)).sum()), "fp": int((flagged & (yte == 0)).sum()),
                      "fn": int((~flagged & (yte == 1)).sum()), "tn": int((~flagged & (yte == 0)).sum())})
    # How well do the corrected scores match what happened? Compare by score band.
    bands = [0, 0.02, 0.1, 0.3, 0.6, 1.0001]
    calibration = []
    for lo, hi in zip(bands[:-1], bands[1:]):
        inside = (te >= lo) & (te < hi)
        if inside.sum():
            calibration.append({"band": f"{lo:.2f} to {min(hi, 1):.2f}", "payments": int(inside.sum()),
                                "mean_score": round(float(te[inside].mean()), 4), "fraud_share": round(float(yte[inside].mean()), 4)})
    summary["calibration_gradient_boosting"] = calibration
    Path(args.results, "metrics.json").write_text(json.dumps(summary, indent=2) + "\n")

    model_json = {
        "kind": "gradient_boosting",
        "features": [{"name": f, "label": LABELS[f]} for f in FEATURES],
        **export_boosting(gb, Xtr, prior_shift),
        "default_threshold": results["gradient_boosting"]["test"]["threshold"],
        "threshold_table": table,
        "metrics": summary,
        "base_rate": round(float(base_rate), 5),
    }
    Path(args.export, "model.json").write_text(json.dumps(model_json, separators=(",", ":")) + "\n")

    rng = np.random.default_rng(3)
    fraud_idx = np.flatnonzero(yte == 1)
    legit_idx = np.flatnonzero(yte == 0)
    pick = np.sort(np.concatenate([rng.choice(fraud_idx, min(70, len(fraud_idx)), replace=False),
                                   rng.choice(legit_idx, 630, replace=False)]))
    sample = test.iloc[pick]
    stream = []
    for i, (_, row) in zip(pick, sample.iterrows()):
        stream.append({
            "id": row.txn_id, "ts": row.ts.strftime("%Y-%m-%d %H:%M"), "customer": row.customer_id, "merchant": row.merchant_id,
            "category": row.category, "amount": float(row.amount), "home": int(row.customer_zip), "where": int(row.merchant_zip),
            "fraud": int(row.is_fraud), "x": [round(float(v), 6) for v in row[FEATURES]], "py": round(float(te[i]), 6),
        })
    Path(args.export, "stream.json").write_text(json.dumps({
        "note": "700 payments from the held-out test period: 70 fraud and 630 honest, in time order. Fraud is over-represented here so the stream is worth watching; the trade-off numbers use the whole test period at its true rate.",
        "transactions": stream}, separators=(",", ":")) + "\n")
    print(f"wrote {args.results}/metrics.json, {args.results}/pr_curve.csv, {args.export}/model.json, {args.export}/stream.json")


if __name__ == "__main__":
    main()
