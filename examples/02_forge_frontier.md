# Forge Frontier: nimbus connector refactor

## Status: in progress
## Phase: 3 of 5

## Tasks

1. Investigate the existing connector implementation in `src/connectors/`
   and document the V1/V2 schema split that is currently in place. We need
   to figure out which connectors use V1 and which use V2, and what the
   differences are.

2. Create a new shared interface called `ConnectorBase` that both V1 and V2
   connectors can implement. This should be in `src/connectors/base.ts` and
   should define the common methods that all connectors need to provide,
   such as `connect`, `disconnect`, `sync`, and `getStatus`.

3. Migrate the Slack connector from V1 to V2 in order to validate the new
   interface. Make sure that all existing tests continue to pass.

4. Migrate the Notion connector from V1 to V2. This is going to be more
   complex because Notion uses a different authentication flow that requires
   OAuth2.

5. Migrate the Google Drive connector. This is the most complex of the three
   because it has the largest number of API endpoints and requires handling
   of large file uploads.

6. After all connectors are migrated, remove the V1 base class and clean up
   any remaining references to it in the codebase.

## Dependencies
- Task 2 depends on task 1 being complete
- Tasks 3, 4, 5 depend on task 2 being complete
- Task 6 depends on tasks 3, 4, 5 all being complete

## Notes
This refactor is being driven by the need to reduce technical debt in the
connector layer. The V1/V2 split has been a source of bugs and confusion
for new contributors, so unifying them under a single interface should make
the codebase much easier to work with going forward.
