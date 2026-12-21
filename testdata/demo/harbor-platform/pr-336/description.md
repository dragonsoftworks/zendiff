Adds a **read replica** for reporting queries and a replication-lag alert.

## Changes

```hcl
resource "aws_db_instance" "replica" {
  identifier          = "harbor-replica"
  replicate_source_db = aws_db_instance.primary.identifier
  instance_class      = "db.r6g.large"
}
```

```yaml
- alert: ReplicaLagHigh
  expr: aws_rds_replica_lag_seconds{db="harbor-replica"} > 120
  for: 10m
```

## Rollout

```bash
./scripts/plan.sh   # ENVIRONMENT=staging first
terraform -chdir=envs/staging apply plan.tfplan
```

Cost: about **$410/month** for staging and production together.

> Security review required: the replica allows connections from the reporting VPC (`10.40.0.0/16`).
