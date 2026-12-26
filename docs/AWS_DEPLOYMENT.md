# Lightweight AWS Deployment

## Recommended MVP topology

Deploy in `ap-south-1` unless provider/data-policy validation requires another region.

```mermaid
flowchart TB
    Users["Clinic browsers / provider webhooks"] --> CF["CloudFront + AWS WAF"]
    CF --> ALB["Application Load Balancer"]
    ALB --> App["ECS Fargate\nNext.js/API modular monolith"]
    ALB --> Voice["ECS Fargate\nVoice WebSocket gateway"]
    App --> RDS[("RDS PostgreSQL")]
    App --> Redis[("ElastiCache Serverless")]
    App --> SQS["SQS queues + DLQs"]
    App --> Secrets["Secrets Manager + KMS"]
    Voice --> Speech["Speech / AI providers"]
    SQS --> Worker["ECS worker or Lambda"]
    Worker --> S3[("S3 temporary encrypted media")]
    Worker --> RDS
    App --> Logs["CloudWatch + OpenTelemetry"]
    Voice --> Logs
    Worker --> Logs
```

## Cost-conscious first deployment

- One small Fargate web task, autoscaling from 1.
- One separate voice-gateway task only when live calls begin.
- RDS PostgreSQL `db.t4g.micro` or `small` in development; Multi-AZ only for production.
- ElastiCache Serverless or replace with SQS-only flows until real-time hold contention justifies Redis.
- SQS standard queues with DLQs.
- S3 lifecycle deletion for temporary media.
- CloudFront/WAF after the pilot URL stabilises.
- AWS Budgets alert at 50%, 80% and 100% of the agreed monthly ceiling.

Do not run clinical media processing on a public developer laptop.

## Network

- Public subnets: ALB only.
- Private subnets: Fargate tasks, RDS, cache.
- NAT cost can be reduced during development with VPC endpoints where practical.
- RDS accepts connections only from the application security group.
- Administrative access through SSM, never an exposed SSH port.

## Secrets and encryption

- Store Google refresh token, Exotel keys, Daily key, Meta token and AI keys in Secrets Manager.
- Encrypt RDS, S3, logs and secrets with KMS.
- Generate short-lived provider tokens server-side.
- Apply S3 bucket policy denying unencrypted writes and public access.
- Separate development, staging and production AWS accounts where feasible.

## Media retention

1. Daily writes raw tracks to `s3://.../temporary/{clinic}/{encounter}/`.
2. Object tags include consent ID, encounter ID and `delete_after`.
3. `ehr.note_approved` creates an immediate deletion job.
4. S3 lifecycle provides a second deletion control at 24–48 hours.
5. Deletion worker emits `media.deletion_completed`.
6. Database keeps hashes/provenance, not the media.

## CI/CD

```text
pull request
  -> type check
  -> unit/state-machine tests
  -> dependency and secret scan
  -> build container
  -> deploy staging
  -> smoke booking
  -> manual production approval
  -> ECS rolling deployment
```

Use immutable image tags and retain the previous task definition for rollback.

## Availability strategy

- One availability zone is acceptable only for a non-clinical demo.
- Production RDS is Multi-AZ.
- At least two web tasks across availability zones during clinic hours.
- Queue external writes so a temporary Google/WhatsApp outage does not lose work.
- Maintain printable and manual fallback procedures.

## Environment promotion

| Environment | External actions |
|---|---|
| Local | All mock adapters |
| Development | Provider sandboxes; no real patient data |
| Staging | Test numbers/calendars and synthetic patients |
| Production | Verified clinic credentials and approved templates |

## Go-live checklist

- Data-flow and retention review completed.
- Clinic consent scripts approved.
- Provider agreements and data-processing terms reviewed.
- Restore drill completed.
- Live call fallback number tested.
- WhatsApp opt-out and human escalation tested.
- Alerting routed to an accountable owner.
- Clinical-note golden-set review signed off by both specialties.
