---
name: disaster-recovery-and-backup-testing
description: Use when validating backup integrity or running a failover/DR drill to confirm actual RTO/RPO against documented targets
category: sre
kit: sre
role: Site Reliability Engineer
---

# Disaster Recovery and Backup Testing

## Overview

Restores a production backup into a scratch environment to verify it is actually usable, then runs a failover drill to measure real RTO/RPO against the documented DR targets.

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

This check targets AWS as the worked example. If the service backs up through Azure Backup or Google Cloud's Backup and DR, use `az`/`gcloud` and their equivalent restore commands instead of the ones below — the check is `warn`-only since the backend varies by organization.

## Workflow

1. Inventory what's supposed to be backed up and confirm a recent recovery point actually exists: `aws backup list-recovery-points-by-backup-vault --backup-vault-name <vault>` (or the RDS/EBS/S3-specific snapshot-listing equivalent). Check the timestamp, not just that the job "succeeded."
2. Restore into an isolated scratch environment, never into anything production-adjacent: `aws backup start-restore-job --recovery-point-arn <arn> --metadata '{"...":"..."}' --iam-role-arn <role>`, targeting a scratch account/VPC.
3. Verify data integrity once restored, beyond "the restore job says complete":
   - Row/record counts and checksums against a known-good baseline (or the source, if still available).
   - An application-level smoke test: bring up the app pointed at the restored data and exercise a handful of real read/write paths.
4. Run a failover drill on a schedule (quarterly is a common baseline), not only when forced: trigger the documented failover procedure end-to-end (DNS cutover, promote a replica, activate a standby region) in a non-prod or controlled prod-adjacent environment.
5. Measure actual RTO (time from declared failure to service restored) and RPO (data-loss window, from last consistent backup/replica to failure point) during the drill using real timestamps — don't estimate.
6. Compare measured RTO/RPO against the documented targets. If the drill exceeds them, that's the finding — file it as an action item, don't quietly widen the target to match reality.
7. Record the drill (date, scope, measured RTO/RPO, gaps found) so the next drill has a baseline to compare against.

## Common Mistakes

- Treating "the backup job shows green" as proof the backup is restorable — untested backups routinely fail to restore due to schema drift, missing secrets, or expired encryption keys.
- Restoring into or near production to "save time" — risks corrupting real data or triggering duplicate side effects (emails, webhooks, charges) from the restored copy.
- Only checking that the restore command exited 0, skipping application-level verification that the data is actually usable.
- Running the DR drill once for an audit and never again — infrastructure changes (new services, new dependencies) silently invalidate untested failover procedures.
- Widening the RTO/RPO target after a failed drill instead of fixing the gap that caused it.
