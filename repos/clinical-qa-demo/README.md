# Clinical Question Answering demo

Ask a question about a patient's notes and see the passage that answers it,
with the supporting sentence highlighted.

**Live demo:** https://sriya19.github.io/My-Portfolio/demos/clinical-qa/

![The demo: a question, the quoted answer and the ranked passages](docs/screenshot.png)

> **Every patient and note in this repository is made up.** I wrote them for
> this demo. Nothing here comes from a real record or from any clinical
> dataset. This is a software demo and is not for medical use.

This is a rebuild of a course team project. The original used Sentence-BERT
(all-MiniLM-L6-v2) for retrieval, FAISS for search and GPT-4 to write answers
behind a Gradio interface, and was scored with BERTScore and ROUGE. It ran on
data that cannot be shared, so this version starts from an empty folder with
notes I wrote myself.

## What it does

1. `data/generate_notes.py` writes 48 notes for 12 invented patients (an
   admission note, a progress note, a note from another team and a discharge
   summary each) and 348 questions with known answers. 36 of the questions have
   no answer in the notes on purpose.
2. `src/build_index.py` splits the notes into sentences, embeds each one
   together with its note title and section heading, builds a FAISS index and
   exports a small bundle for the browser.
3. `src/evaluate.py` ranks the passages for every question and reports how
   often the right one comes first.
4. The browser demo does the same ranking in JavaScript and quotes the best
   sentence. It says "not found in the notes" when the best match is weak.

There is no language model in this version. The answer is always a sentence
copied from the notes.

## Run it

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
bash scripts/fetch_model.sh              # gte-small, 34 MB, MIT licence

python data/generate_notes.py            # notes.json and questions.json
python src/build_index.py                # embeddings, FAISS index, browser bundle
python src/evaluate.py                   # results/evaluation.json
```

## Results

312 questions with a known answer, 12 patients. Each question is ranked against
that patient's four notes: about 20 passages and 28 sentences. A passage is one
section of a note.

| Method | Right passage first | Right passage in top 3 | Exact sentence first | ROUGE-L of the quoted sentence |
|---|---|---|---|---|
| Keyword search (BM25) | 49% | 71% | 46% | 0.51 |
| Search by meaning (gte-small) | 73% | 89% | 71% | 0.74 |

Half of the questions are worded close to the notes and half are loose
paraphrases, such as "What do the doctors think is wrong?" for the diagnosis.

| Right passage first | Close wording | Paraphrase |
|---|---|---|
| Keyword search | 74% | 24% |
| Search by meaning | 83% | 63% |

### Choosing the embedding model

`src/compare_models.py` runs the same test with other small models.

| Model | Size | Right passage first | In top 3 |
|---|---|---|---|
| all-MiniLM-L6-v2 (used in the original project) | 23 MB | 57% | 77% |
| multi-qa-MiniLM-L6-cos-v1 | 23 MB | 61% | 78% |
| gte-small (used here) | 34 MB | 73% | 89% |

### The "not found" rule

The demo refuses to answer when the best match scores under a threshold. The
threshold (0.835) was chosen on patients P01 to P06 and tested on P07 to P12.

| On the six held-out patients | Count |
|---|---|
| Questions with an answer | 156 |
| Right passage shown | 94 |
| Wrong passage shown | 23 |
| Refused although the answer was there | 39 |
| Questions with no answer | 18 |
| Correctly refused | 14 |
| Answered although nothing was there | 4 |

The rule is cautious: it turns away a quarter of the questions that do have an
answer in order to refuse most of those that do not.

## What I learned

- **Context matters.** A sentence such as "Return if fever comes back" says
  nothing about being discharge advice. Embedding each sentence with its note
  title and section heading raised "right passage first" from 65% to 73%.
- **The model choice mattered more than tuning.** Swapping the embedding model
  moved the top result from 57% to 73% right. Mixing in keyword scores did not
  help the better model.
- **Keyword search is fine until people rephrase.** It drops from 74% to 24%
  on paraphrased questions.

## Limits

- The notes are short and tidy. Real notes are long, full of abbreviations and
  often contradict each other.
- I wrote both the notes and the questions, so the questions suit the notes
  better than real ones would.
- The system finds and quotes text. It does not reason across notes or work
  out anything that is not written down.
- Retrieval is limited to one patient at a time, about 20 passages. A real
  record has thousands.
- Not for medical use.

## Files

```
data/generate_notes.py   the invented patients, notes and questions
src/wordpiece.py         BERT tokenizer, mirrored in web/embedder.js
src/embed.py             sentence embeddings through ONNX Runtime
src/retrieve.py          BM25, cosine similarity and passage ranking
src/build_index.py       embeddings, FAISS index and browser bundle
src/evaluate.py          hit rates and the "not found" rule
src/compare_models.py    the model comparison above
web/                     the JavaScript versions used by the demo page
results/                 evaluation.json and model_comparison.json
```
