# Fraud Detection demo

Score a stream of payments, choose where to set the threshold, and see why each
payment was flagged.

**Live demo:** https://sriya19.github.io/My-Portfolio/demos/fraud/

![The demo: a stream of scored payments, a threshold slider and a precision and recall curve](docs/screenshot.png)

This is a rebuild of a course team project in which I worked on exploratory
analysis, feature engineering and evaluation. The original was designed on
Databricks and PySpark with a synthetic bank payments dataset. This version is
written from scratch so it can be shared in public. **All data here is
synthetic.** I could not confirm the reuse terms of the original dataset, so a
script in this repo generates its own.

## What it does

1. `src/generate_data.py` makes about 325,000 payments for 3,000 made-up
   customers over 180 days. About 1.1% are fraud, arriving in short episodes on
   a stolen card. Some honest behaviour (shopping sprees, trips) is made to look
   unusual on purpose, so the problem is not trivially easy.
2. `src/features_spark.py` is a PySpark pipeline that builds the features for
   each payment from what was known before it. It runs on a laptop in Spark
   local mode and unchanged on a cluster.
3. `src/train.py` splits the data by time, trains logistic regression, random
   forest and gradient boosting with class weights, and writes the results.
4. The gradient boosting model is exported as plain numbers (`export/model.json`)
   and runs in the browser with about 60 lines of JavaScript (`web/model.js`).

## Run it

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt            # PySpark also needs Java 17 or newer

python src/generate_data.py --out data/transactions.csv
python src/features_spark.py --in data/transactions.csv --out data/features.parquet
python src/train.py --features data/features.parquet
node tests/check_export.mjs                # the browser model matches scikit-learn
```

The full run takes about four minutes on a 4-core laptop. `data/sample_200_rows.csv`
shows the shape of the generated file without running anything.

## Results

Measured on the last 15% of days: 48,756 payments, 521 of them fraud. Each
threshold is chosen on the validation period for the best F1 and then applied
to the test period.

| Model | Precision | Recall | PR-AUC | Flags per 1,000 payments |
|---|---|---|---|---|
| Logistic regression | 0.84 | 0.42 | 0.59 | 5.3 |
| Random forest | 0.94 | 0.55 | 0.74 | 6.3 |
| Gradient boosting | 0.89 | 0.56 | 0.75 | 6.7 |

Accuracy is left out on purpose. Fraud is about 1% of payments, so a model that
flags nothing would be about 99% accurate and catch no fraud. The full numbers,
including ROC-AUC and accuracy, are in `results/metrics.json`.

## How leakage is avoided

- **Split by time.** Days 0 to 125 train the models, days 126 to 152 choose the
  thresholds, days 153 to 179 are the test.
- **Features look backwards only.** Every window in the Spark pipeline ends one
  row or one second before the payment being scored.
- **No label in the features.** The fraud rate per category is learned from the
  training period only and then applied to later periods.

## Features

| Feature | Meaning |
|---|---|
| `log_amount` | Size of the payment |
| `amount_vs_usual`, `amount_z` | Amount compared with this customer's earlier payments |
| `hour`, `is_night` | Time of day |
| `txn_1h`, `txn_24h`, `log_amount_24h` | Recent activity on the card |
| `tiny_1h` | Payments under $5 in the last hour, a sign of card testing |
| `hours_since_prev` | Time since the previous payment |
| `new_merchant`, `new_category` | First time at this merchant or in this category |
| `zip_mismatch`, `away_share_prior` | Merchant outside the home area, and how usual that is for the customer |
| `cust_txn_prior` | Length of the customer's history |
| `category_risk` | Fraud rate of the category in the training period |

## Limits

- The data is synthetic. Real fraud is messier, changes over time and comes
  with delayed labels.
- The risk score is not a calibrated probability. Class weights push scores up.
  A prior correction brings them closer, but in the test period payments scored
  between 0.10 and 0.30 were fraud 39% of the time.
- The model misses fraud that looks ordinary: normal amounts, hours apart, near
  home. Catching it would need device or merchant signals this data does not have.
- The "why was this flagged" breakdown follows each payment's path through the
  trees. It explains this model's score. It does not prove cause.
- This is a rebuild of a course project. It never ran in production.

## Files

```
src/generate_data.py    synthetic payments
src/features_spark.py   PySpark feature pipeline
src/train.py            time split, three models, metrics, browser export
tests/check_export.mjs  compares the JavaScript model with scikit-learn
web/model.js            the model in JavaScript, used by the demo page
export/                 model.json and stream.json used by the demo
results/                metrics.json and pr_curve.csv
```
