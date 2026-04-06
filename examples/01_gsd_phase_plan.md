# Phase 7: Add JWT refresh token rotation

## Goal
The goal of this phase is to implement secure refresh token rotation for the
authentication system. We need to make sure that every time a refresh token
is used, a new one is issued and the old one is invalidated. This is in order
to mitigate the risk of token theft and replay attacks.

## Background
Currently, our authentication implementation issues a long-lived refresh token
that is reused on every refresh. This is not really ideal because if an attacker
gets hold of the refresh token, they can use it indefinitely. We would like to
move to a rotation scheme where each refresh issues a brand new token and
invalidates the previous one.

## Steps

1. First of all, we need to investigate the current authentication middleware
   in `src/auth/middleware.ts` and figure out where refresh tokens are being
   issued and validated.
2. Next, we should add a new database table called `refresh_tokens` that stores
   the token, the user id, the issued at timestamp, and a `revoked` boolean.
3. Then we need to modify the refresh endpoint so that when a refresh token is
   presented, we check the database, mark the old one as revoked, and issue a
   brand new token in its place.
4. After that, we should add a background job that periodically cleans up old
   revoked tokens from the database in order to keep the table small.
5. Finally, we need to make sure to add tests that cover the happy path, the
   replay attack scenario, and the cleanup job.

## Acceptance criteria
- A refresh token can only be used once. Subsequent uses must return a 401.
- The old token is marked as revoked in the database immediately upon refresh.
- The cleanup job removes revoked tokens older than 30 days.
- All existing authentication tests continue to pass.

## Notes
Please make sure to coordinate with the mobile team before merging, because
they will need to update their token storage logic to handle rotation.
