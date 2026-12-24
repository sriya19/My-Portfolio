# Abalone Age Prediction

Estimate the age of an abalone from its size and weight, without cutting the shell.

**Live demo:** https://sriya19.github.io/My-Portfolio/demos/abalone/

![The demo: sliders for the measurements, the predicted age and a 3D shell](docs/screenshot.png)

The age of an abalone is found by cutting the shell, staining it and counting
rings under a microscope. This project asks how well the age can be estimated
from measurements that are quick to take: length, diameter, height and four
weights.

## Data

The [UCI Abalone dataset](https://doi.org/10.24432/C55C7W): 4,177 shells
measured in Tasmania, each with seven measurements, a sex class (male, female
or infant) and a ring count. Age in years is the ring count plus 1.5.

Nash, W., Sellers, T., Talbot, S., Cawthorn, A. and Ford, W. (1994). Abalone.
UCI Machine Learning Repository. Licensed CC BY 4.0. The file `data/abalone.data`
is included unchanged under that licence.

Four rows are removed before training because their height is 0 mm or over
80 mm, which cannot be right.

## Run it

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python src/train.py                  # results/metrics.json and export/model.json
node tests/check_export.mjs          # the browser model matches scikit-learn
```

## Results

3,338 shells were used for training and 835 were held out before any model was
fitted. Models were tuned with 5-fold cross-validation on the training shells
and scored once on the held-out shells.

| Model | R² | Typical error (MAE) | RMSE | R² in cross-validation |
|---|---|---|---|---|
| Linear regression | 0.55 | 1.60 years | 2.18 years | 0.54 |
| Support vector machine | 0.58 | 1.45 years | 2.10 years | 0.56 |
| Random forest | 0.56 | 1.52 years | 2.14 years | 0.56 |
| Gradient boosting | 0.55 | 1.53 years | 2.18 years | 0.55 |

All four models land close together. Size and weight explain a bit more than
half of the variation in age, and no choice of model changes that much.

The error depends on age:

| Predicted age | Held-out shells | Typical error |
|---|---|---|
| Under 8 years | 49 | 0.8 years |
| 8 to 10 years | 148 | 1.0 years |
| 10 to 12 years | 306 | 1.4 years |
| 12 years and over | 332 | 2.0 years |

## A correction

An earlier version of this project reported an R² of 0.92 for a random forest
and about 0.6 for every other model. The code fitted each model on the full
dataset and then scored it on a test split taken from the same rows. A random
forest can memorise its training rows, so it looked far better than it was.

`src/train.py` reproduces the mistake on purpose and prints it next to the
real numbers: a random forest scored on rows it was trained on shows an R² of
0.94. On shells it has never seen, it scores 0.56. Only the held-out numbers
are reported here.

The earlier version was also titled "Abalone Age and Infant Gender Prediction".
The dataset has no gender to predict. "Infant" is one of three values of the
sex column, meaning an animal that is not yet mature.

## The browser demo

Gradient boosting is exported as plain arrays (`export/model.json`) and runs
in about 15 lines of JavaScript (`web/model.js`). The support vector machine
scores slightly better but needs thousands of support vectors, so the tree
model is the one in the demo. `tests/check_export.mjs` compares the JavaScript
predictions with scikit-learn on 200 held-out shells.

One detail worth knowing: scikit-learn compares 32-bit feature values with
thresholds that can sit a hair below a data value. The export keeps thresholds
at full precision and the JavaScript uses `Math.fround`, otherwise a few
predictions drift.

## Limits

- Abalone keep adding rings after they stop growing, so old shells are
  underestimated.
- One species, one region, measured in the early 1990s.
- Ring counts themselves are not exact. The dataset notes that counting is
  hard and the 1.5 year offset is an approximation.
- The 3D shell in the demo is an illustration, not a reconstruction.

## Files

```
data/abalone.data        the UCI dataset, unchanged (CC BY 4.0)
src/train.py             split, four models, metrics and browser export
tests/check_export.mjs   compares the JavaScript model with scikit-learn
web/model.js             the model in JavaScript
results/metrics.json     every number in this README
export/model.json        trees, slider ranges and typical shapes for the demo
```
