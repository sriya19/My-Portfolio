"""PySpark feature pipeline for the fraud model.

Runs on a laptop in Spark local mode and unchanged on a cluster.
Every feature for a transaction uses only what was known before that
transaction, so nothing from the future (and no fraud label) leaks in.

Usage:
    python src/features_spark.py --in data/transactions.csv --out data/features.parquet
"""
from __future__ import annotations

import argparse

from pyspark.sql import DataFrame, SparkSession, Window
from pyspark.sql import functions as F

HOUR = 3600
DAY = 24 * HOUR


def build_features(tx: DataFrame) -> DataFrame:
    tx = (tx.withColumn("ts", F.to_timestamp("ts"))
            .withColumn("t", F.col("ts").cast("long"))
            .withColumn("zip_mismatch", (F.col("customer_zip") != F.col("merchant_zip")).cast("int"))
            .withColumn("tiny", (F.col("amount") < 5).cast("int")))

    by_customer = Window.partitionBy("customer_id").orderBy("t", "txn_id")
    before = by_customer.rowsBetween(Window.unboundedPreceding, -1)           # all earlier rows
    by_time = Window.partitionBy("customer_id").orderBy("t")
    last_hour = by_time.rangeBetween(-HOUR, -1)                               # strictly earlier seconds
    last_day = by_time.rangeBetween(-DAY, -1)
    first_at_merchant = Window.partitionBy("customer_id", "merchant_id").orderBy("t", "txn_id")
    first_in_category = Window.partitionBy("customer_id", "category").orderBy("t", "txn_id")

    tx = (tx
          .withColumn("cust_txn_prior", F.count("amount").over(before))
          .withColumn("cust_mean_prior", F.avg("amount").over(before))
          .withColumn("cust_std_prior", F.stddev_samp("amount").over(before))
          .withColumn("away_share_prior", F.avg("zip_mismatch").over(before))
          .withColumn("txn_1h", F.count("amount").over(last_hour))
          .withColumn("txn_24h", F.count("amount").over(last_day))
          .withColumn("amount_24h", F.coalesce(F.sum("amount").over(last_day), F.lit(0.0)))
          .withColumn("tiny_1h", F.coalesce(F.sum("tiny").over(last_hour), F.lit(0)))
          .withColumn("prev_t", F.lag("t").over(by_customer))
          .withColumn("new_merchant", (F.row_number().over(first_at_merchant) == 1).cast("int"))
          .withColumn("new_category", (F.row_number().over(first_in_category) == 1).cast("int")))

    usual = F.coalesce(F.col("cust_mean_prior"), F.col("amount"))
    spread = F.when(F.col("cust_std_prior") > 0, F.col("cust_std_prior"))
    return (tx
            .withColumn("hour", F.hour("ts"))
            .withColumn("is_night", (F.hour("ts") < 6).cast("int"))
            .withColumn("day_of_week", F.dayofweek("ts"))
            .withColumn("log_amount", F.log1p("amount"))
            .withColumn("amount_vs_usual", F.col("amount") / usual)
            .withColumn("amount_z", F.coalesce((F.col("amount") - usual) / spread, F.lit(0.0)))
            .withColumn("log_amount_24h", F.log1p("amount_24h"))
            .withColumn("hours_since_prev", F.coalesce((F.col("t") - F.col("prev_t")) / HOUR, F.lit(30 * 24.0)))
            .withColumn("away_share_prior", F.coalesce(F.col("away_share_prior"), F.lit(0.0)))
            .select("txn_id", "ts", "customer_id", "merchant_id", "category", "age_band",
                    "customer_zip", "merchant_zip", "amount", "is_fraud",
                    "log_amount", "amount_vs_usual", "amount_z", "hour", "is_night", "day_of_week",
                    "txn_1h", "txn_24h", "log_amount_24h", "tiny_1h", "hours_since_prev",
                    "new_merchant", "new_category", "zip_mismatch", "away_share_prior", "cust_txn_prior"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--in", dest="src", default="data/transactions.csv")
    parser.add_argument("--out", default="data/features.parquet")
    parser.add_argument("--master", default="local[*]")
    args = parser.parse_args()

    spark = (SparkSession.builder.master(args.master).appName("fraud-features")
             .config("spark.sql.shuffle.partitions", "8")
             .config("spark.sql.session.timeZone", "UTC")
             .config("spark.ui.enabled", "false").getOrCreate())
    spark.sparkContext.setLogLevel("ERROR")
    raw = spark.read.csv(args.src, header=True, inferSchema=True)
    features = build_features(raw)
    features.coalesce(1).write.mode("overwrite").parquet(args.out)
    done = spark.read.parquet(args.out)
    print(f"{done.count():,} rows, {len(done.columns)} columns -> {args.out}")
    spark.stop()
