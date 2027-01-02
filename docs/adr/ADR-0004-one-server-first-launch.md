# ADR-0004 — One Linux server with Docker Compose for the first launch

**Status:** PROPOSED. The operator chose one server on 2027-01-02; their merge of the pull request accepts this record.
**Date:** 2027-01-02 · **WP:** WP-0158 · **Deviates from:** TF-001 §12 (Kubernetes, Helm, managed PostgreSQL,
point-in-time recovery)

## Context

TF-001 §12 froze a Kubernetes production with a managed database. Nothing of it exists: the Helm and Terraform
folders are placeholders. The first launch is a single-tenant pilot (ADR-0002) in one country, with a target of 100
people at the same time, 99.5% availability a month, and recovery within 4 hours to at most 24 hours earlier.

## Decision

Production is one Linux server running the images of this repository with Docker Compose
(`infrastructure/production`). What §12, §14 and §15 ask for otherwise stays:

- HTTPS at the entrance, with only the proxy open to the internet
- separate API and worker, and a migration step that finishes before the API starts
- a database account for the app that cannot change the schema
- base images pinned by digest and scanned, secrets outside the repository
- daily encrypted backups on another machine, with a restore that CI exercises
- an alert that fires when the server goes silent

## Alternatives

- **Kubernetes now.** It survives the loss of a machine, but needs a cluster, a managed database and someone to run
  them, for a load that one server carries.
- **A hosted app platform.** Less to run, but the scanner, the reader of title deeds, the sign-in server and the
  document store would each need their own replacement.

## Consequences

- A server failure stops the service until it is repaired or restored. 99.5% allows about 3.6 hours a month.
- Up to 24 hours of work can be lost, which the recovery target allows. Point-in-time recovery waits for a managed database.
- Rate limits are counted inside the one API process. A second API process needs a shared counter first.
- Move to TF-001 §12 when the service needs more than one API process, an outage of hours is no longer acceptable,
  or a contract asks for it. The images, settings and migration step carry over unchanged.
