---
name: disaster-recovery-and-backup-testing
description: Use when validating backup integrity or running a failover/DR drill to confirm actual RTO/RPO against documented targets
category: sre
kit: sre
role: Site Reliability Engineer
provider: codex
---

# Disaster Recovery and Backup Testing (Codex CLI)

## Overview

Restores a production backup into a scratch environment to verify it is actually usable, then runs a failover drill to measure real RTO/RPO against the documented DR targets. Codex can run the restore-and-verify steps against a confirmed scratch environment, but any command that touches a production or prod-adjacent account must be escalated to the user to run outside the sandbox — a wrong profile/region here can corrupt real data or trigger real customer-facing side effects.

## When to Use

- A backup has never actually been restored and there's no evidence it would work in a real disaster.
- Compliance, a customer, or a postmortem action item requires periodic proof of restorable backups and/or failover capability.
- RTO/RPO targets exist on paper but have never been measured against a real drill.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "aws-cli",
      "label": "AWS CLI installed (or the equivalent az/gcloud CLI for other cloud backends)",
      "check": {"kind": "binary", "value": "aws"},
      "severity": "warn",
      "install": "https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html",
      "docs": "https://docs.aws.amazon.com/aws-backup/latest/devguide/whatisbackup.html"
    }
  ]
}
```

This check targets AWS as the worked example. If the service backs up through Azure Backup or Google Cloud's Backup and DR, use `az`/`gcloud` and their equivalent restore commands instead — the check is `warn`-only since the backend varies by organization.

## Workflow

Run every AWS/az/gcloud command through Codex's sandboxed shell exec tool. Before any restore or failover command, state which account/profile and environment it targets and confirm it is the intended scratch/drill environment — never infer this from a default profile, and never assume cloud credentials scoped to production are safe to use just because they're present in the sandbox.

1. Inventory recovery points via shell exec: `aws backup list-recovery-points-by-backup-vault --backup-vault-name <vault>`. Check the timestamp of the most recent one, not just that the last backup job "succeeded."
2. Confirm with the user which scratch account/VPC to restore into, then run the restore: `aws backup start-restore-job --recovery-point-arn <arn> --metadata '{"...":"..."}' --iam-role-arn <role>` — pass `--profile <scratch-profile>` explicitly rather than relying on whatever default is configured in the sandbox environment.
3. Verify data integrity via shell exec: row/record counts and checksums against a known-good baseline, plus a smoke test hitting the restored data through the app.
4. For the failover drill step, treat anything beyond a fully isolated scratch environment (an actual DNS cutover, promoting a real replica, activating a real standby region) as out of scope for the sandboxed exec tool — tell the user the exact command to run themselves outside the sandbox, then wait for confirmation before continuing.
5. Record real timestamps from command output (not estimates) to compute RTO/RPO, and report the measured numbers against the documented targets.
6. Write the drill record (date, scope, measured RTO/RPO, gaps found) to a file in the repo's runbook/doc location.

## Common Mistakes

- Running a restore or failover command without first confirming the target account/profile with the user — the biggest real-world DR-drill accident is drilling against production by mistake.
- Treating "the backup job shows green" as proof the backup is restorable — verify with an actual restore, not the job status.
- Only checking that the restore command exited 0 via shell exec, skipping application-level verification that the data is actually usable.
- Attempting an actual production DNS cutover or replica promotion from inside the sandbox instead of escalating it to the user to run outside the sandbox.
- Widening the RTO/RPO target after a failed drill instead of reporting the gap as a finding.
