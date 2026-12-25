
import json
import random
import time
from pathlib import Path

import mlflow
import numpy as np
import pandas as pd
import torch
import yaml

from torch import nn
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import train_test_split

from src.features import Featurizer
from src.model import FastText, collate
from src.tracking import setup_mlflow


def batches(xs, ys, size, shuffle=True, rng=None):
    """Generate batches of feature IDs and target labels."""

    indices = list(range(len(xs)))

    if shuffle:
        if rng is None:
            rng = random.Random(42)
        rng.shuffle(indices)

    for start in range(0, len(indices), size):
        batch_indices = indices[start:start + size]

        batch_x = [xs[i] for i in batch_indices]
        batch_y = [ys[i] for i in batch_indices]

        yield batch_x, batch_y


def evaluate(model, xs, ys, size=512):
    """Evaluate model and return accuracy and macro F1."""

    model.eval()
    predictions = []

    with torch.no_grad():
        for start in range(0, len(xs), size):
            batch_x = xs[start:start + size]

            ids, offsets = collate(batch_x)
            logits = model(ids, offsets)

            predictions.extend(
                logits.argmax(dim=1).tolist()
            )

    accuracy = accuracy_score(ys, predictions)

    macro_f1 = f1_score(
        ys,
        predictions,
        average="macro",
        zero_division=0
    )

    return accuracy, macro_f1


def main():

    start_time = time.time()

    # --------------------------------------------------
    # 1. Load configuration
    # --------------------------------------------------

    with open("params.yaml") as file:
        params = yaml.safe_load(file)

    fp = params["features"]
    tp = params["train"]
    dp = params["data"]

    random.seed(tp["seed"])
    np.random.seed(tp["seed"])
    torch.manual_seed(tp["seed"])

    # --------------------------------------------------
    # 2. Load prepared datasets
    # --------------------------------------------------

    train_df = pd.read_csv("data/prepared/train.csv")
    test_df = pd.read_csv("data/prepared/test.csv")

    labels = sorted(train_df["label"].unique())

    label_to_id = {
        label: index
        for index, label in enumerate(labels)
    }

    # Create a stratified training/validation split
    train_indices, val_indices = train_test_split(
        np.arange(len(train_df)),
        test_size=0.20,
        random_state=tp["seed"],
        stratify=train_df["label"]
    )

    train_texts = train_df.iloc[train_indices]["text"].tolist()
    val_texts = train_df.iloc[val_indices]["text"].tolist()

    y_train = np.array([
        label_to_id[label]
        for label in train_df.iloc[train_indices]["label"]
    ])

    y_val = np.array([
        label_to_id[label]
        for label in train_df.iloc[val_indices]["label"]
    ])

    y_test = np.array([
        label_to_id[label]
        for label in test_df["label"]
    ])

    print("Dataset source:", dp["source"])
    print("Training records:", len(train_texts))
    print("Validation records:", len(val_texts))
    print("Testing records:", len(test_df))
    print("Classes:", labels)

    # Fit vocabulary only on training data
    featurizer = Featurizer.fit(
        train_texts,
        ngrams=fp["ngrams"],
        min_count=fp["min_count"],
        buckets=fp["buckets"]
    )

    X_train = [
        featurizer.transform_one(text)
        for text in train_texts
    ]

    X_val = [
        featurizer.transform_one(text)
        for text in val_texts
    ]

    X_test = [
        featurizer.transform_one(text)
        for text in test_df["text"]
    ]

    print("\nVocabulary size:", len(featurizer.vocab))
    print("Embedding rows:", featurizer.num_embeddings)

    # --------------------------------------------------
    # 4. Calculate inverse-frequency class weights
    # --------------------------------------------------

    class_counts = np.bincount(
        y_train,
        minlength=len(labels)
    )

    if np.any(class_counts == 0):
        raise ValueError(
            "At least one class has no training examples."
        )

    use_class_weights = tp.get("class_weighting", False)

    class_weights = (
        len(y_train) / (len(labels) * class_counts)
        if use_class_weights
        else None
    )

    class_weights_tensor = (
        torch.tensor(class_weights, dtype=torch.float32)
        if use_class_weights
        else None
    )

    print("\nClass weighting:", use_class_weights)

    if use_class_weights:
        for label, count, weight in zip(
            labels, class_counts, class_weights
        ):
            print(f"{label}: count={count}, weight={weight:.4f}")

    # --------------------------------------------------
    # 5. Create fastText model
    # --------------------------------------------------

    model = FastText(
        num_embeddings=featurizer.num_embeddings,
        dim=tp["dim"],
        num_classes=len(labels)
    )

    optimizer = torch.optim.SGD(
        model.parameters(),
        lr=tp["lr"]
    )

    # Configurable summed cross-entropy
    criterion = nn.CrossEntropyLoss(
        weight=class_weights_tensor,
        reduction="sum"
    )

    total_steps = (
        tp["epochs"] *
        int(np.ceil(len(X_train) / tp["batch_size"]))
    )

    scheduler = torch.optim.lr_scheduler.LambdaLR(
        optimizer,
        lr_lambda=lambda step: max(
            0.0,
            1.0 - step / total_steps
        )
    )

    # --------------------------------------------------
    # 6. Initialize MLflow
    # --------------------------------------------------

    setup_mlflow()

    final_accuracy = 0.0
    final_macro_f1 = 0.0
    final_loss = 0.0

    # --------------------------------------------------
    # 7. Train with class weighting
    # --------------------------------------------------

    weight_label = "weighted" if use_class_weights else "unweighted"

    with mlflow.start_run(
        run_name=f"ticketrouter-fasttext-{weight_label}-dim{tp['dim']}-ng{fp['ngrams']}"
    ):
    #with mlflow.start_run(
    #    run_name=f"ticketrouter-fasttext-{"weighted" if use_class_weights else "unweighted"}-dim{tp["dim"]}-ng{fp["ngrams"]}"
    #):

        mlflow.log_params({
            "data_source": dp["source"],
            "dim": tp["dim"],
            "ngrams": fp["ngrams"],
            "min_count": fp["min_count"],
            "buckets": fp["buckets"],
            "epochs": tp["epochs"],
            "learning_rate": tp["lr"],
            "batch_size": tp["batch_size"],
            "seed": tp["seed"],
            "class_weighting": use_class_weights,
            "loss_reduction": "sum"
        })

        if use_class_weights:
            mlflow.log_metrics({
                f"class_weight_{label}": float(weight)
                for label, weight in zip(labels, class_weights)
            })

        rng = random.Random(tp["seed"])

        best_val_macro_f1 = -1.0
        best_epoch = 0
        best_state = None

        for epoch in range(tp["epochs"]):

            model.train()
            total_loss = 0.0

            for batch_x, batch_y in batches(
                X_train,
                y_train,
                tp["batch_size"],
                shuffle=True,
                rng=rng
            ):

                ids, offsets = collate(batch_x)

                targets = torch.tensor(
                    batch_y,
                    dtype=torch.long
                )

                optimizer.zero_grad()
                logits = model(ids, offsets)
                loss = criterion(logits, targets)

                loss.backward()
                optimizer.step()
                scheduler.step()

                total_loss += loss.item()

            train_loss = total_loss / len(X_train)

            val_accuracy, val_macro_f1 = evaluate(
                model,
                X_val,
                y_val
            )

            mlflow.log_metrics({
                "train_loss": train_loss,
                "val_accuracy": val_accuracy,
                "val_macro_f1": val_macro_f1,
                "learning_rate": optimizer.param_groups[0]["lr"]
            }, step=epoch + 1)

            print(
                f"Epoch {epoch + 1}/{tp['epochs']} | "
                f"Loss: {train_loss:.4f} | "
                f"Val Accuracy: {val_accuracy:.4f} | "
                f"Val Macro F1: {val_macro_f1:.4f}"
            )

            if val_macro_f1 > best_val_macro_f1:
                best_val_macro_f1 = val_macro_f1
                best_epoch = epoch + 1

                best_state = {
                    key: value.detach().cpu().clone()
                    for key, value in model.state_dict().items()
                }

        model.load_state_dict(best_state)
        model.eval()

        final_accuracy, final_macro_f1 = evaluate(
            model,
            X_test,
            y_test
        )

        final_loss = train_loss

        print("\\nBest epoch:", best_epoch)
        print("Best validation macro F1:", round(best_val_macro_f1, 4))
        print("Final test accuracy:", round(final_accuracy, 4))
        print("Final test macro F1:", round(final_macro_f1, 4))

        # --------------------------------------------------
        # 8. Save model artifacts
        # --------------------------------------------------

        model_dir = Path("models")
        model_dir.mkdir(parents=True, exist_ok=True)

        torch.save(
            model.state_dict(),
            model_dir / "model.pt"
        )

        np.savez(
            model_dir / "weights.npz",
            embedding=model.embedding.weight.detach().cpu().numpy(),
            fc_weight=model.fc.weight.detach().cpu().numpy(),
            fc_bias=model.fc.bias.detach().cpu().numpy()
        )

        featurizer.save(
            model_dir / "featurizer.json"
        )

        run_id = mlflow.active_run().info.run_id

        config = {
            "labels": labels,
            "dim": tp["dim"],
            "num_embeddings": featurizer.num_embeddings,
            "mlflow_run_id": run_id,
            "data_source": dp["source"],
            "class_weighting": use_class_weights,
            "best_epoch": best_epoch,
            "best_val_macro_f1": best_val_macro_f1,
            "class_weights": (
                {
                    label: float(weight)
                    for label, weight in zip(labels, class_weights)
                }
                if use_class_weights else None
            )
        }

        with open(model_dir / "config.json", "w") as file:
            json.dump(config, file, indent=2)

        # --------------------------------------------------
        # 9. Save evaluation metrics
        # --------------------------------------------------

        train_seconds = time.time() - start_time

        metrics_dir = Path("metrics")
        metrics_dir.mkdir(parents=True, exist_ok=True)

        metrics = {
            "accuracy": final_accuracy,
            "macro_f1": final_macro_f1,
            "train_loss": final_loss,
            "train_seconds": train_seconds,
            "class_weighting": use_class_weights,
            "best_epoch": best_epoch,
            "best_val_macro_f1": best_val_macro_f1
        }

        with open(
            metrics_dir / "fasttext.json",
            "w"
        ) as file:
            json.dump(metrics, file, indent=2)

        mlflow.log_metric(
            "train_seconds",
            train_seconds
        )

        print("\nTraining completed!")
        print("Final metrics:", metrics)
        print("Model saved in:", model_dir)


if __name__ == "__main__":
    main()
