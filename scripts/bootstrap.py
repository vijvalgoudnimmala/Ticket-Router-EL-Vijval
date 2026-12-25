
import os
import sys
import json
import time
import signal
import subprocess
from pathlib import Path
from urllib.parse import urlparse

import yaml
import requests
from pycloudflared import try_cloudflare

ROOT = Path(__file__).resolve().parent.parent
os.chdir(ROOT)

config = yaml.safe_load((ROOT / "config/runtime.yaml").read_text())

RUNTIME = ROOT / "runtime"
LOGS = RUNTIME / "logs"
RUNTIME.mkdir(exist_ok=True)
LOGS.mkdir(exist_ok=True)

processes = {}
tunnels = {}

def run(command, cwd=ROOT, check=True):
    print("$", " ".join(map(str, command)))
    return subprocess.run(
        command, cwd=cwd, check=check, text=True
    )

def wait_http(url, name, timeout=60):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            response = requests.get(url, timeout=5)
            if response.status_code == 200:
                print(f"[PASS] {name}: {url}")
                return response
        except requests.RequestException:
            pass
        time.sleep(2)
    raise RuntimeError(f"{name} did not become healthy: {url}")

def start_process(name, command, port, env=None, cwd=ROOT):
    # Stop an old process occupying this port.
    subprocess.run(
        ["bash", "-lc", f"fuser -k {port}/tcp"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL
    )
    time.sleep(1)

    log = open(LOGS / f"{name}.log", "w")
    process = subprocess.Popen(
        command,
        cwd=cwd,
        env=env or os.environ.copy(),
        stdout=log,
        stderr=subprocess.STDOUT,
        start_new_session=True
    )
    processes[name] = process
    return process

def create_tunnel(name, port):
    tunnel = try_cloudflare(port=port, verbose=True)
    tunnels[name] = tunnel
    if tunnel.process.poll() is not None:
        raise RuntimeError(f"{name} Cloudflare tunnel exited.")
    return tunnel.tunnel

def main():
    print("\n======================================")
    print("       TICKETROUTER BOOTSTRAP")
    print("======================================\n")

    # 1. Validate Drive and persistent storage.
    drive = Path(config["storage"]["drive_root"])
    if not drive.exists():
        raise RuntimeError("Google Drive is not mounted.")

    for key in ["dvc_remote", "mlflow_artifacts"]:
        Path(config["storage"][key]).mkdir(parents=True, exist_ok=True)

    # 2. Pull latest code, then restore DVC model.
    print("\n[1/7] Updating GitHub repository")
    run(["git", "pull", "--ff-only"])

    print("\n[2/7] Restoring DVC model")
    run(["dvc", "pull"])

    # 3. Start MLflow with persistent database and artifact storage.
    print("\n[3/7] Starting MLflow")
    mlflow_db = Path(config["storage"]["mlflow_database"])
    artifact_dir = Path(config["storage"]["mlflow_artifacts"])

    mlflow_cmd = [
        "mlflow", "server",
        "--backend-store-uri", f"sqlite:///{mlflow_db}",
        "--artifacts-destination", str(artifact_dir),
        "--serve-artifacts",
        "--default-artifact-root", "mlflow-artifacts:/",
        "--host", "0.0.0.0",
        "--port", "5000",
        "--allowed-hosts", "*",
    ]

    start_process("mlflow", mlflow_cmd, 5000)
    wait_http("http://127.0.0.1:5000/health", "MLflow")

    # 4. Start backend temporarily with local-only CORS.
    print("\n[4/7] Starting backend")
    backend_env = os.environ.copy()
    backend_env["TICKETROUTER_CORS_ORIGINS"] = (
        "http://127.0.0.1:5173,http://localhost:5173"
    )

    start_process(
        "backend",
        ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"],
        8000,
        env=backend_env
    )
    wait_http("http://127.0.0.1:8000/health", "Backend")

    # 5. Create public tunnels.
    print("\n[5/7] Creating Cloudflare tunnels")
    backend_url = create_tunnel("backend", 8000)
    frontend_url = create_tunnel("frontend", 5173)
    mlflow_url = create_tunnel("mlflow", 5000)

    # Restart MLflow with its exact public hostname and CORS origin.
    print("\nConfiguring public MLflow access")
    from urllib.parse import urlparse

    mlflow_host = urlparse(mlflow_url).netloc

    mlflow_public_cmd = [
        "mlflow", "server",
        "--backend-store-uri", f"sqlite:///{mlflow_db}",
        "--artifacts-destination", str(artifact_dir),
        "--serve-artifacts",
        "--default-artifact-root", "mlflow-artifacts:/",
        "--host", "0.0.0.0",
        "--port", "5000",
        "--allowed-hosts", f"{mlflow_host},localhost,127.0.0.1",
        "--cors-allowed-origins", mlflow_url,
    ]

    start_process("mlflow", mlflow_public_cmd, 5000)
    wait_http("http://127.0.0.1:5000/health", "MLflow public configuration")

    # 6. Restart backend with exact frontend CORS origin.
    print("\n[6/7] Configuring public application")
    backend_env["TICKETROUTER_CORS_ORIGINS"] = frontend_url

    start_process(
        "backend",
        ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"],
        8000,
        env=backend_env
    )
    wait_http("http://127.0.0.1:8000/health", "Backend")

    frontend_dir = ROOT / "frontend"
    (frontend_dir / ".env.local").write_text(
        f"VITE_API_BASE_URL={backend_url}\n"
    )

    if not (frontend_dir / "node_modules").exists():
        run(["npm", "install"], cwd=frontend_dir)

    start_process(
        "frontend",
        [
            "npm", "run", "dev", "--",
            "--host", "0.0.0.0", "--port", "5173"
        ],
        5173,
        cwd=frontend_dir
    )

    # 7. Verify and save URLs.
    print("\n[7/7] Final health checks")
    wait_http(backend_url + "/health", "Public backend", timeout=90)
    wait_http(frontend_url, "Public frontend", timeout=90)
    wait_http(mlflow_url + "/health", "Public MLflow", timeout=90)

    urls = {
        "frontend": frontend_url,
        "backend": backend_url,
        "mlflow": mlflow_url,
        "started_at": time.strftime("%Y-%m-%d %H:%M:%S")
    }

    (RUNTIME / "urls.json").write_text(json.dumps(urls, indent=2))

    print("\n======================================")
    print("       TICKETROUTER IS LIVE")
    print("======================================")
    print("Frontend:", frontend_url)
    print("Backend :", backend_url)
    print("MLflow  :", mlflow_url)
    print("======================================")
    print("Runtime URLs saved to runtime/urls.json")
    print("Keep this Colab runtime active.")

    # Keep tunnel handles and child processes alive.
    while True:
        for name, tunnel in tunnels.items():
            if tunnel.process.poll() is not None:
                raise RuntimeError(f"{name} tunnel stopped.")
        for name, process in processes.items():
            if process.poll() is not None:
                raise RuntimeError(f"{name} service stopped. Check runtime/logs/{name}.log")
        time.sleep(15)

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nBootstrap interrupted.")
    except Exception as exc:
        print(f"\nBOOTSTRAP FAILED: {exc}")
        sys.exit(1)
