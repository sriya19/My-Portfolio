"""Predict the age of an abalone from its size and weight.

Trains four models on the UCI Abalone dataset with a clean split: the test
set is put aside before anything is fitted and is used once, at the end.

Usage:
    python src/train.py
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.model_selection import KFold, cross_validate, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVR

ROOT = Path(__file__).resolve().parent.parent
COLUMNS = ["sex", "length", "diameter", "height", "whole_weight", "shucked_weight", "viscera_weight", "shell_weight", "rings"]
NUMERIC = COLUMNS[1:8]
FEATURES = [*NUMERIC, "sex_F", "sex_I", "sex_M"]
AGE_OFFSET = 1.5          # the dataset's own rule: age in years is rings + 1.5
UNIT_SCALE = 200          # the file stores millimetres and grams divided by 200


def load() -> tuple[pd.DataFrame, dict]:
    df = pd.read_csv(ROOT / "data" / "abalone.data", names=COLUMNS)
    before = len(df)
    bad_height = (df.height <= 0) | (df.height > 0.4)       # 0 mm, or taller than 80 mm: recording errors
    df = df[~bad_height].reset_index(drop=True)
    for level in "FIM":
        df[f"sex_{level}"] = (df.sex == level).astype(int)
    return df, dict(rows_in_file=before, rows_removed=int(bad_height.sum()), rows_used=len(df))


def export_boosting(model: GradientBoostingRegressor) -> dict:
    """Trees as plain arrays for the browser. A regression forest predicts
    start + learning_rate * (sum of one leaf value per tree)."""
    trees = []
    for est in model.estimators_[:, 0]:
        t = est.tree_
        # Thresholds are kept at full precision. scikit-learn compares 32-bit feature values
        # against them, and some thresholds sit a hair below a data value on purpose.
        trees.append({"f": [int(v) for v in t.feature], "t": [float(v) for v in t.threshold],
                      "l": [int(v) for v in t.children_left], "r": [int(v) for v in t.children_right],
                      "v": [round(float(v), 5) for v in t.value[:, 0, 0]]})
    return {"start": float(model.init_.constant_[0, 0]), "learning_rate": float(model.learning_rate), "trees": trees}


def main() -> None:
    df, cleaning = load()
    X, y = df[FEATURES].to_numpy(float), df.rings.to_numpy(float)
    # Hold out 20% first. Stratify on ring bands so old, rare shells land in both parts.
    bands = pd.cut(df.rings, [0, 6, 8, 10, 12, 15, 40], labels=False)
    X_train, X_test, y_train, y_test, df_train, df_test = train_test_split(X, y, df, test_size=0.2, random_state=42, stratify=bands)

    models = {
        "linear_regression": LinearRegression(),
        "support_vector_machine": make_pipeline(StandardScaler(), SVR(C=10, epsilon=0.6, gamma="scale")),
        "random_forest": RandomForestRegressor(n_estimators=400, min_samples_leaf=5, n_jobs=-1, random_state=0),
        "gradient_boosting": GradientBoostingRegressor(n_estimators=300, max_depth=3, learning_rate=0.05, subsample=0.8, random_state=0),
    }
    folds = KFold(n_splits=5, shuffle=True, random_state=0)
    results = {}
    for name, model in models.items():
        cv = cross_validate(model, X_train, y_train, cv=folds, scoring=("r2", "neg_mean_absolute_error"))
        model.fit(X_train, y_train)                       # training rows only
        predicted = model.predict(X_test)                 # the test rows are seen here for the first time
        results[name] = {
            "cv_r2": round(float(cv["test_r2"].mean()), 3),
            "cv_mae_years": round(float(-cv["test_neg_mean_absolute_error"].mean()), 2),
            "test_r2": round(float(r2_score(y_test, predicted)), 3),
            "test_mae_years": round(float(mean_absolute_error(y_test, predicted)), 2),
            "test_rmse_years": round(float(root_mean_squared_error(y_test, predicted)), 2),
        }
        r = results[name]
        print(f"{name:24s} cross-validated R2 {r['cv_r2']:.3f} | test R2 {r['test_r2']:.3f}  MAE {r['test_mae_years']:.2f} years  RMSE {r['test_rmse_years']:.2f}")

    # What the old version did by mistake: fit on every row, then score on rows it had already seen.
    leaky = RandomForestRegressor(n_estimators=400, n_jobs=-1, random_state=0).fit(X, y)
    leaky_r2 = round(float(r2_score(y_test, leaky.predict(X_test))), 3)
    print(f"For comparison, a random forest scored on rows it was trained on: R2 {leaky_r2} (not a real result)")

    gb = models["gradient_boosting"]
    predicted = gb.predict(X_test)
    age = predicted + AGE_OFFSET
    by_band = []
    for low, high, label in [(0, 8, "under 8 years"), (8, 10, "8 to 10 years"), (10, 12, "10 to 12 years"), (12, 99, "12 years and over")]:
        inside = (age >= low) & (age < high)
        if inside.sum():
            by_band.append({"from": low, "to": high, "label": label, "shells": int(inside.sum()),
                            "typical_error_years": round(float(np.abs(predicted[inside] - y_test[inside]).mean()), 2)})

    summary = {
        "data": {**cleaning, "train_rows": len(y_train), "test_rows": len(y_test), "source": "UCI Machine Learning Repository, Abalone, CC BY 4.0, doi:10.24432/C55C7W"},
        "target": "rings; age in years is rings + 1.5",
        "split": "20% held out before training, stratified by ring band, random_state=42. Cross-validation uses the training rows only.",
        "models": results,
        "leakage_check": {"random_forest_scored_on_its_training_rows_r2": leaky_r2,
                          "note": "This is what scoring on already-seen rows looks like. It is not a result."},
        "error_by_predicted_age": by_band,
    }
    (ROOT / "results").mkdir(exist_ok=True)
    (ROOT / "results" / "metrics.json").write_text(json.dumps(summary, indent=2) + "\n")

    # ----- Browser export
    to_units = lambda col: 1 if col.startswith("sex") else UNIT_SCALE
    grid = np.quantile(df.length, np.linspace(0.01, 0.99, 30))
    typical = []
    for centre in grid:                                     # typical shape at each length, for the linked sliders
        near = df[(df.length - centre).abs() <= 0.02]
        typical.append({"length": round(float(centre * UNIT_SCALE), 1),
                        **{c: round(float(near[c].median() * UNIT_SCALE), 2) for c in NUMERIC[1:]}})
    rng = np.random.default_rng(1)
    rows = rng.choice(len(X_test), 200, replace=False)
    export = {
        "features": FEATURES, "unit_scale": UNIT_SCALE, "age_offset": AGE_OFFSET,
        **export_boosting(gb),
        "ranges": {c: {"min": round(float(df[c].quantile(0.005) * UNIT_SCALE), 1), "max": round(float(df[c].quantile(0.995) * UNIT_SCALE), 1),
                       "median": round(float(df[c].median() * UNIT_SCALE), 1)} for c in NUMERIC},
        "typical_by_length": typical,
        "metrics": summary,
        "checks": [{"x": [float(v) for v in X_test[i]], "rings": round(float(predicted[i]), 6)} for i in rows],
    }
    (ROOT / "export").mkdir(exist_ok=True)
    (ROOT / "export" / "model.json").write_text(json.dumps(export, separators=(",", ":")) + "\n")
    print(f"wrote results/metrics.json and export/model.json ({(ROOT / 'export' / 'model.json').stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
