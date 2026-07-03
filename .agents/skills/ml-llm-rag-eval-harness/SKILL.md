---
name: "LLM & RAG Evaluation Harness"
description: "Builds a reproducible offline eval harness for LLM and RAG systems covering retrieval quality, faithfulness/groundedness, hallucination, and regression gates. Use when shipping a prompt, model, or retrieval change."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "ml"
tags: ["llm", "rag", "evaluation", "hallucination", "retrieval"]
icon: "file-search"
prerequisites:
  - id: "python3"
    label: "Python 3.10+"
    check:
      kind: "binary"
      value: "python3"
      version: ">=3.10"
    severity: "block"
    install: "Install via pyenv or your OS package manager"
  - id: "llm-api-key"
    label: "LLM provider API key configured"
    check:
      kind: "env"
      value: "ANTHROPIC_API_KEY"
    severity: "warn"
    install: "Set ANTHROPIC_API_KEY (or the provider key your harness uses) in the environment"
    docs: "https://docs.anthropic.com/en/api/getting-started"
  - id: "eval-dataset"
    label: "Eval question/answer set present"
    check:
      kind: "file"
      value: "./evals"
    severity: "warn"
    install: "Provide a curated eval set of questions with reference answers and source docs"
---

# LLM & RAG Evaluation Harness
Use this skill to build a reproducible offline evaluation harness for LLM and RAG systems and gate prompt, model, or retrieval changes against regressions.

A single anecdotal good answer is not evidence; pin the eval set, the model/prompt version, and decoding params so runs are comparable.

## Inputs
A curated eval set (questions, reference answers, and source documents for RAG), the system under test (prompt + model + retrieval config), the prior/baseline version, decoding parameters, and the metric thresholds for the regression gate.

## Safety
- Never send secrets, PII, or proprietary data to external model APIs unless the provider and data policy are approved.
- Pin model id, prompt version, temperature, and seed; an unpinned eval run cannot gate a change.
- Use an LLM-as-judge only with a rubric and a human-spot-checked sample; do not treat judge scores as ground truth.
- Report cost and token usage per run; fail loudly on truncation, refusals, or tool-call errors rather than scoring them as passes.

## Workflow
1. Assemble the eval set: representative and adversarial questions, reference answers, and (for RAG) the gold source passages; version it in `./evals`.
2. Evaluate retrieval first: recall@k, precision@k, and MRR of retrieved chunks against gold passages; a generation failure is often a retrieval failure.
3. Score generation quality: faithfulness/groundedness to retrieved context, answer relevance, and hallucination rate using RAGAS or a rubric-driven LLM-as-judge plus exact/semantic match where applicable.
4. Run a safety and robustness pass: refusal correctness, prompt-injection resistance on untrusted context, and format/schema adherence for structured outputs.
5. Compare candidate versus baseline on the identical pinned set; compute per-metric deltas, flag regressions, and record cost/latency/token deltas.
6. Apply the gate and write the report: pass only if quality metrics clear thresholds with no faithfulness or safety regression, and include failing examples for review.

## Summary
Reports retrieval and generation metrics, faithfulness/hallucination and safety results, candidate-vs-baseline deltas with cost and latency, the gate decision, and concrete failing examples to fix before shipping.
