# Building the Mindcube demo data

The demo page reads one file, `../catalog.json`. These scripts make it.

```bash
pip install numpy scikit-learn umap-learn onnxruntime
python fetch_catalog.py                                    # public records from data.cdc.gov
python build_data.py --model-dir ../../shared/models/gte-small
```

- `fetch_catalog.py` asks the public Socrata discovery API for dataset records
  on data.cdc.gov that match a list of health topics. It saves the name,
  description, category, tags, date and link of each one. No key is needed and
  no health data itself is downloaded.
- `build_data.py` embeds each record with gte-small, places the records in 3D
  with UMAP so similar ones sit together, groups them into topics with k-means
  and stores the vectors as one byte per dimension.
- `embed.py` and `wordpiece.py` are the same files used in the clinical
  question answering project.
