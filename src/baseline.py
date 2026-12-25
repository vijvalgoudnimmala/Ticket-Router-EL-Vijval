
import json
import time
from pathlib import Path

import mlflow
import pandas as pd

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.pipeline import make_pipeline

from src.tracking import setup_mlflow


def main():

    train = pd.read_csv("data/prepared/train.csv")
    test = pd.read_csv("data/prepared/test.csv")

    setup_mlflow()

    with mlflow.start_run(run_name="baseline-tfidf-logreg"):

        start = time.time()

        clf = make_pipeline(
            TfidfVectorizer(
                ngram_range=(1, 2),
                min_df=2
            ),
            LogisticRegression(max_iter=1000)
        )

        clf.fit(train["text"], train["label"])

        predictions = clf.predict(test["text"])

        metrics = {
            "accuracy": accuracy_score(
                test["label"], predictions
            ),
            "macro_f1": f1_score(
                test["label"],
                predictions,
                average="macro"
            ),
            "train_seconds": time.time() - start
        }

        mlflow.log_params({
            "model": "tfidf+logreg",
            "ngram_range": "1-2"
        })

        mlflow.log_metrics(metrics)

    Path("metrics").mkdir(exist_ok=True)

    with open("metrics/baseline.json", "w") as file:
        json.dump(metrics, file, indent=2)

    print("Baseline evaluation:")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
