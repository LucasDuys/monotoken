# Migration plan: Postgres 14 -> Postgres 16

## Overview
We currently run our production database on Postgres 14, which is going to
reach end of life in November 2026. We need to migrate to Postgres 16 in
order to continue receiving security updates and to benefit from the
performance improvements that have been made in versions 15 and 16.

## Goals
- Migrate the production database from Postgres 14 to Postgres 16
- Ensure zero downtime for the application during the migration
- Validate that all existing queries continue to work correctly
- Take advantage of the new features in Postgres 16 where it makes sense

## Approach
We are going to use logical replication to set up a Postgres 16 instance
as a replica of the Postgres 14 primary. Once the replica is fully caught
up, we will perform a brief switchover to make the Postgres 16 instance
the new primary. This approach minimizes downtime to a few seconds at most.

## Steps

### Phase 1: Preparation
1. Create a new Postgres 16 instance in the staging environment.
2. Set up logical replication from a Postgres 14 staging copy to the new
   instance.
3. Validate that replication is working correctly and that data is being
   kept in sync.
4. Run the full test suite against the Postgres 16 staging instance to
   identify any compatibility issues.
5. Document any breaking changes that need to be addressed in application
   code before the production migration.

### Phase 2: Application changes
1. Update the database driver in `package.json` to a version that is
   compatible with both Postgres 14 and Postgres 16.
2. Modify any queries that use deprecated syntax or features that have
   been removed in Postgres 16.
3. Update the connection pooling configuration to take advantage of the
   improved connection handling in Postgres 16.
4. Add monitoring and alerting for the new instance in our observability
   stack.

### Phase 3: Production migration
1. Schedule a maintenance window for the migration. This should be during
   off-peak hours, ideally on a weekend.
2. Take a fresh backup of the production Postgres 14 database immediately
   before starting the migration.
3. Set up logical replication from the production Postgres 14 primary to
   a new Postgres 16 instance.
4. Wait for the replication to fully catch up. This may take several hours
   depending on the size of the database.
5. Once replication is caught up, perform the switchover. This involves
   stopping writes to the Postgres 14 primary, waiting for the last few
   transactions to replicate, and then promoting the Postgres 16 instance
   to primary.
6. Update the application configuration to point to the new primary.
7. Monitor the application closely for the first hour after the switchover
   to make sure everything is working correctly.

### Phase 4: Cleanup
1. After the new primary has been running for at least 24 hours without
   issues, decommission the old Postgres 14 instance.
2. Update all documentation and runbooks to reflect the new Postgres 16
   instance.
3. Remove any compatibility code that was added during phase 2 and was
   only needed to support both versions.

## Risks and mitigations
- **Risk**: Replication lag causes data loss during switchover.
  **Mitigation**: Wait for replication to fully catch up before switching.
  Have a rollback plan that involves switching back to the Postgres 14
  primary if anything goes wrong.
- **Risk**: Application code is incompatible with Postgres 16.
  **Mitigation**: Run the full test suite against the staging Postgres 16
  instance and fix any issues before the production migration.
- **Risk**: Performance regression on Postgres 16.
  **Mitigation**: Run load tests against the staging Postgres 16 instance
  and compare performance with the Postgres 14 baseline.
