---
name: "ML Experiment & Training Run"
description: "Sets up reproducible training runs with experiment tracking, config-driven hyperparameters, and checkpointing. Use when launching a new training experiment, tuning a model, or making runs reproducible."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "ml"
tags: ["ml", "training", "mlflow", "pytorch", "experiments"]
icon: "flask-conical"
prerequisites:
  - id: "python3"
    label: "Python 3.10+"
    check:
      kind: "binary"
      value: "python3"
      version: ">=3.10"
    severity: "block"
    install: "Install via pyenv or your OS package manager"
  - id: "tracking-uri"
    label: "Experiment tracking endpoint configured"
    check:
      kind: "env"
      value: "MLFLOW_TRACKING_URI"
    severity: "warn"
    install: "Set MLFLOW_TRACKING_URI to your tracking server, or use a local ./mlruns dir"
    docs: "https://mlflow.org/docs/latest/tracking.html"
  - id: "requirements"
    label: "Pinned dependency file present"
    check:
      kind: "file"
      value: "./requirements.txt"
    severity: "warn"
    install: "Add a requirements.txt or environment.yml with pinned versions"
---

# ML Experiment & Training Run
Use this skill to launch reproducible, tracked training experiments with config-driven hyperparameters and reliable checkpointing.

Prefer the repo's existing training entrypoint, config schema, and tracking conventions over inventing new ones.

## Inputs
A model/task definition, the curated dataset and split version, a hyperparameter config (learning rate, batch size, epochs, seed), compute target (CPU/GPU/multi-GPU), and the experiment name.

## Safety
- Never hardcode credentials, tracking tokens, or cloud keys; read them from env or the secret store.
- Do not launch large or long GPU jobs (multi-hour, multi-GPU) without explicit approval and a cost estimate.
- Always pin and log seeds, library versions, and the dataset hash; an unreproducible run is a failed run.
- Do not delete or overwrite prior checkpoints or runs; create a new run id.

## Workflow
1. Capture the environment: pin seeds (`torch`, `numpy`, `random`), record library versions, CUDA version, and the dataset/split hash from the curation step.
2. Externalize config: use Hydra or a YAML/JSON config so hyperparameters are versioned and overridable from the CLI; never edit values inline.
3. Start tracking: open an `mlflow` (or Weights & Biases) run, log params, dataset hash, git SHA, and the resolved config artifact.
4. Train with checkpointing: save best/last checkpoints by the validation metric, enable early stopping, and log train/val curves each epoch or step.
5. Log artifacts and metrics: final metrics, learning curves, the config, environment file, and the model checkpoint; tag the run with the experiment name and git SHA.
6. Smoke-test the saved checkpoint: reload it and run inference on a few held-out samples to confirm the artifact is usable before handoff.

## Summary
Reports the run id and tracking link, final train/val metrics, the dataset and git hashes used, checkpoint location, and whether the run is reproducible and the artifact loads cleanly.
