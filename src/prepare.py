
from pathlib import Path

import pandas as pd
import yaml

from datasets import load_dataset
from sklearn.model_selection import train_test_split


OUT = Path("data/prepared")

SELECTED_QUEUES = [
    "Technical Support",
    "Product Support",
    "Customer Service",
    "IT Support",
    "Billing and Payments",
    "Returns and Exchanges",
]


def load_ag_news():
    ds = load_dataset("fancyzhx/ag_news")
    names = ds["train"].features["label"].names

    outputs = []

    for split in ("train", "test"):
        df = ds[split].to_pandas()

        outputs.append(
            pd.DataFrame({
                "text": df["text"],
                "label": [names[i] for i in df["label"]],
            })
        )

    return outputs[0], outputs[1]


def load_tickets(test_size, seed):
    ds = load_dataset("Tobi-Bueck/customer-support-tickets")
    df = ds["train"].to_pandas()

    # English records and six selected support queues
    df = df[
        (df["language"] == "en") &
        (df["queue"].isin(SELECTED_QUEUES))
    ].copy()

    # Clean subject and body
    df["subject"] = df["subject"].fillna("").str.strip()
    df["body"] = df["body"].fillna("").str.strip()

    # Remove records with no usable text
    df = df[
        (df["subject"] != "") |
        (df["body"] != "")
    ].copy()

    # Combine subject and body
    df["text"] = (
        df["subject"] + " " + df["body"]
    ).str.strip()

    # Deduplicate using normalized subject and body
    df["dedup_key"] = (
        df["subject"].str.lower() + " " +
        df["body"].str.lower()
    ).str.replace(r"\s+", " ", regex=True).str.strip()

    df = df.drop_duplicates(
        subset="dedup_key",
        keep="first"
    ).copy()

    df = df[["text", "queue"]].rename(
        columns={"queue": "label"}
    )

    train, test = train_test_split(
        df,
        test_size=test_size,
        random_state=seed,
        stratify=df["label"],
    )

    return train, test


def main():
    with open("params.yaml") as file:
        params = yaml.safe_load(file)["data"]

    source = params["source"]
    test_size = params["test_size"]
    seed = params["seed"]

    if source == "ag_news":
        train, test = load_ag_news()

    elif source == "tickets":
        train, test = load_tickets(test_size, seed)

    else:
        raise ValueError(f"Unsupported data source: {source}")

    OUT.mkdir(parents=True, exist_ok=True)

    train.to_csv(OUT / "train.csv", index=False)
    test.to_csv(OUT / "test.csv", index=False)

    print(f"Source: {source}")
    print(f"Training records: {len(train)}")
    print(f"Testing records: {len(test)}")

    print("\nTraining queue distribution:")
    print(train["label"].value_counts())

    print("\nTesting queue distribution:")
    print(test["label"].value_counts())


if __name__ == "__main__":
    main()
