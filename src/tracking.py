import os
import mlflow

def setup_mlflow():
    tracking_uri = os.getenv(
        "MLFLOW_TRACKING_URI",
        "sqlite:////content/drive/MyDrive/ticketrouter-mlflow/mlflow.db"
    )

    mlflow.set_tracking_uri(tracking_uri)
    mlflow.set_experiment("ticket-router")