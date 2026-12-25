# TicketRouter — End-to-End MLOps Support Ticket Routing

TicketRouter is an end-to-end MLOps application that automatically classifies and routes customer support tickets into the right support queue using a PyTorch FastText-style text classifier, tracked with **DVC** and **MLflow**, served via **FastAPI**, monitored with **Evidently**, and deployed live on **Render** with **GitHub Actions CI/CD**.

---

## Live Deployments

| Component | URL |
| :--- | :--- |
| **Frontend Web App** | https://ticket-router-el-vijval.onrender.com |
| **Backend API (FastAPI)** | https://ticketrouter-api-vijval.onrender.com |
| **API Health Check** | https://ticketrouter-api-vijval.onrender.com/health |
| **MLflow Tracking UI** | https://ticketrouter-mlflow-vijval.onrender.com |
| **Model Release Artifact** | GitHub Release `model-v1.0.0` (`ticketrouter-model-v1.zip`) |

> **Note:** Free-tier Render services may take 30–60 seconds to wake up on the first request.

---

## Project Architecture & Workflow

1. **Data Preparation & Pipeline Orchestration (DVC):**
   * Reproducible 3-stage pipeline defined in `dvc.yaml`: `prepare` → `baseline` → `train`.
   * Dataset split: **17,026 training tickets** and **4,257 test tickets** across **6 support queues**.
   * Google Drive configured as the DVC remote storage (`ticketrouter-dvc`).
2. **Model Training & Experiment Tracking (MLflow):**
   * Compares a TF-IDF + Logistic Regression baseline against a custom FastText-style neural classifier.
   * Logs parameters, metrics, and artifacts to a SQLite MLflow backend synced to the live Render MLflow server under the `ticket-router` experiment.
3. **API Serving & Frontend:**
   * **FastAPI** backend (`app/main.py`) serves `/health` and `/api/tickets` with CORS configured for the Render frontend.
   * Loads trained artifacts (`config.json`, `model.pt`, `featurizer.json`) on startup via lifespan events.
4. **Testing & CI/CD (Pytest + GitHub Actions):**
   * Automated unit and API tests (`tests/test_features_model.py`, `tests/test_api.py`) using a mocked `TicketPredictor` before FastAPI lifespan startup.
   * GitHub Actions workflow (`.github/workflows/ci.yml`) runs tests and builds/pushes the Docker image to GHCR (`ghcr.io/vijvalgoudnimmala/ticket-router-el-vijval`).
5. **Data Drift Monitoring (Evidently):**
   * `src/monitor.py` compares live ticket traffic from the API against `reference_monitoring.csv` (17,026 records) and generates HTML drift reports under `reports/`.

---

## Model Performance

| Model | Accuracy | Macro F1 | Training Time | Notes |
| :--- | :---: | :---: | :---: | :--- |
| **TF-IDF + Logistic Regression** (Baseline) | `0.5586` | `0.4957` | ~25.4s | Strong baseline |
| **FastText-style Classifier** (Production) | `0.5525` | `0.5331` | ~158.8s | Unweighted, dim 50, n-grams 2, 10 epochs |

### Current Monitoring Snapshot (Evidently)
* Compared **50 live production tickets** against **17,026 reference tickets**.
* Flagged **DRIFT DETECTED** across all 3 tracked features: `text_length`, `word_count`, and `queue`.

---

## Repository Structure

```text
Ticket-Router-EL-Vijval/
├── .github/workflows/
│   └── ci.yml                  # GitHub Actions CI/CD (pytest + GHCR Docker build)
├── app/
│   ├── main.py                 # FastAPI app, routes, and CORS configuration
│   └── predictor.py            # Model loading and inference wrapper
├── src/
│   ├── prepare.py              # Data preparation stage
│   ├── baseline.py             # TF-IDF + Logistic Regression baseline
│   ├── features.py             # N-gram featurizer
│   ├── model.py                # FastText-style PyTorch model
│   ├── train.py                # Training script with MLflow logging
│   ├── tracking.py             # MLflow tracking utilities
│   └── monitor.py              # Evidently drift monitoring script
├── tests/
│   ├── test_features_model.py  # Feature & model unit tests
│   └── test_api.py             # FastAPI endpoint tests (with MockPredictor)
├── dvc.yaml                    # DVC pipeline definition
├── dvc.lock                    # Locked DVC stage outputs & hashes
├── params.yaml                 # Hyperparameters & pipeline config
├── reference_monitoring.csv    # Baseline reference dataset for drift checks
├── requirements.txt            # Training & pipeline dependencies
├── requirements-serve.txt      # API serving dependencies
├── requirements-monitor.txt    # Evidently monitoring dependencies
└── LICENSE                     # MIT License
```

---

## Quick Start (Local Development)

### 1. Clone the repository
```bash
git clone https://github.com/vijvalgoudnimmala/Ticket-Router-EL-Vijval.git
cd Ticket-Router-EL-Vijval
```

### 2. Run the ML pipeline (DVC)
```bash
pip install -r requirements.txt
dvc repro
dvc metrics show
```

### 3. Run the FastAPI server
```bash
pip install -r requirements-serve.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Verify the server is running:
```bash
curl http://127.0.0.1:8000/health
```

Test a ticket prediction:
```bash
curl -X POST http://127.0.0.1:8000/api/tickets \
  -H "Content-Type: application/json" \
  -d '{
    "subject": "Unable to access account",
    "description": "I cannot log in to my account.",
    "customer_name": "Demo User",
    "customer_email": "demo@example.com",
    "priority": "High"
  }'
```

### 4. Run Tests
```bash
pip install "pytest>=8.0" "httpx>=0.27"
python -m pytest -v
```

### 5. Generate Drift Monitoring Report
```bash
pip install -r requirements-monitor.txt
TICKETROUTER_API_URL="https://ticketrouter-api-vijval.onrender.com/api/tickets" python -m src.monitor
```
The generated HTML report will be saved in the `reports/` directory.

---

## Known Limitations & Future Improvements
* **Class Imbalance & Calibration:** The current FastText-style model uses unweighted training, which can lead to overconfident predictions (e.g., `confidence: 1.0`) and misrouting on certain queries (such as login issues routed to *Billing and Payments*). Adding class weights, temperature scaling/calibration, and hyperparameter tuning are planned next steps.
* **Duplicate Run Cleanup:** Ensure standalone training scripts are not run separately from `dvc repro` when logging to MLflow to avoid duplicate experiment runs.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.