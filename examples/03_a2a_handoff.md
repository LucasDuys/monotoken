# Subagent handoff: research-agent -> implementation-agent

## Context
You are taking over from the research agent. The research agent has just
completed an investigation into the best approach for implementing rate
limiting in our API gateway. Below is a summary of what was found and what
you need to do next.

## Research findings
The research agent investigated three different approaches to rate limiting:

1. **Token bucket algorithm**: This is the most common approach and is used
   by AWS API Gateway and Stripe. It is relatively simple to implement and
   provides good burst handling. However, it requires storing state per user
   in Redis or a similar cache.

2. **Leaky bucket algorithm**: This is similar to token bucket but with a
   fixed output rate. It is better for smoothing out bursty traffic but is
   slightly more complex to implement.

3. **Fixed window counter**: This is the simplest approach but has the
   well-known boundary problem where users can send 2x the rate at the
   window boundary.

The research agent recommends going with the token bucket approach because
it is the most flexible and is well understood by the team.

## Your task
Now that the research is complete, you need to implement the token bucket
rate limiter. Here are the specific things you need to do:

1. Create a new file `src/middleware/rateLimit.ts` that exports a middleware
   function called `rateLimit(options)`.
2. Use Redis to store the token buckets, with one key per user id. The key
   should be `ratelimit:{userId}` and should expire after 1 hour of inactivity.
3. The middleware should accept options for `tokensPerSecond` and `bucketSize`.
4. When a request comes in, the middleware should check if the user has
   enough tokens. If yes, decrement and proceed. If no, return a 429 response
   with a `Retry-After` header.
5. Add tests in `tests/middleware/rateLimit.test.ts` that cover the happy
   path, the rate-limited path, and the burst handling.

## Constraints
- Do not break the existing authentication middleware
- Make sure the implementation is efficient enough to handle 10000 requests
  per second on a single instance
- Use the existing Redis client from `src/cache/redis.ts`
