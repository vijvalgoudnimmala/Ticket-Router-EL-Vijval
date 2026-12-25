
from pathlib import Path
import json
import sys
import yaml
import mlflow
from mlflow.tracking import MlflowClient

ROOT = Path(__file__).resolve().parent.parent
config = yaml.safe_load((ROOT / "config/runtime.yaml").read_text())

print("\n===================================")
print("       TICKETROUTER PREFLIGHT")
print("===================================\n")

checks = {}

def check(name, condition, detail=""):
    checks[name] = bool(condition)
    status = "PASS" if condition else "FAIL"
    print(f"[{status}] {name}")
    if detail:
        print(f"       {detail}")

# Storage
drive = Path(config["storage"]["drive_root"])
dvc = Path(config["storage"]["dvc_remote"])
mlflow_db = Path(config["storage"]["mlflow_database"])
artifacts = Path(config["storage"]["mlflow_artifacts"])

check("Google Drive mounted", drive.exists())
check("DVC remote available", dvc.exists(), str(dvc))
check("MLflow database available", mlflow_db.exists(), str(mlflow_db))
check("MLflow artifacts available", artifacts.exists(), str(artifacts))

# Project files
for name, key in [
    ("Model configuration", "config"),
    ("Model weights", "weights"),
    ("Model featurizer", "featurizer"),
]:
    path = ROOT / config["model"][key]
    check(name, path.is_file(), str(path))

check("Backend application", (ROOT / "app/main.py").is_file())
check("Frontend package", (ROOT / "frontend/package.json").is_file())
check("DVC configuration", (ROOT / ".dvc/config").is_file())

# MLflow and model registry
try:
    tracking_uri = f"sqlite:///{mlflow_db}"
    mlflow.set_tracking_uri(tracking_uri)
    client = MlflowClient()

    versions = client.search_model_versions(
        f"name='{config['services']['mlflow']['registered_model']}'"
    )
    ready_versions = [
        v for v in versions if v.status == "READY"
    ]

    check(
        "Registered model available",
        len(ready_versions) > 0,
        f"Model: {config['services']['mlflow']['registered_model']}"
    )

    if ready_versions:
        latest = max(ready_versions, key=lambda v: int(v.version))
        check(
            "Model Version 1 preserved",
            any(str(v.version) == "1" for v in ready_versions),
            f"Latest ready version: {latest.version}"
        )
        print(f"       Latest model run: {latest.run_id}")

except Exception as exc:
    check("MLflow registry accessible", False, str(exc))

print("\n===================================")
passed = sum(checks.values())
total = len(checks)
print(f"RESULT: {passed}/{total} checks passed")
print("===================================")

if not all(checks.values()):
    sys.exit(1)
