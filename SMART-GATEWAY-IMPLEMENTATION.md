# Smart Gateway implementation notes

This patch completes the request-processing path in `smart-gateway-service` while retaining the existing services, DTOs, route registry, and management-service contract.

## Implemented request flow

1. Match the incoming path against the atomically published `RouteRegistry`.
2. Validate the HTTP method against the route's `allowedMethods`.
3. Apply the existing Redis fixed-window rate limit.
4. For idempotent POST routes, require `Idempotency-Key`, reserve it atomically in Redis, reject a key reused with a different request, reject concurrent in-progress duplicates, and replay a stored response.
5. Copy request headers while removing hop-by-hop headers, apply configured REQUEST `ADD`/`REMOVE` rules, and attach `X-Correlation-ID`.
6. Map the incoming path suffix from `pathPattern` to `targetPathPrefix`, preserve the query string, and forward the method and raw request body to `targetBaseUrl` using the route timeout.
7. Copy upstream response headers while removing hop-by-hop headers, apply RESPONSE `ADD`/`REMOVE` rules, and return the upstream status and body.
8. Cache non-5xx idempotent POST responses for the configured TTL.

## Changed files

- `smart-gateway-service/src/main/java/com/example/gatehub/gateway/service/GatewayService.java`
- `smart-gateway-service/src/main/java/com/example/gatehub/gateway/service/IdempotencyService.java`
- `smart-gateway-service/src/main/resources/application.properties`

No changes are required to the management API: its existing header-rule contract supports `direction=REQUEST|RESPONSE` and `action=ADD|REMOVE`.

## Configuration

| Property | Default | Environment override |
|---|---:|---|
| `spring.data.redis.host` | `localhost` | `GATEKEEPER_REDIS_HOST` |
| `spring.data.redis.port` | `6379` | `GATEKEEPER_REDIS_PORT` |
| `spring.data.redis.password` | empty | `GATEKEEPER_REDIS_PASSWORD` |
| `gateway.idempotency.ttl` | `24h` | `GATEKEEPER_IDEMPOTENCY_TTL` |
| `gateway.proxy.default-response-timeout-ms` | `5000` | `GATEKEEPER_PROXY_TIMEOUT_MS` |

`responseTimeoutMs` on an individual route overrides the default proxy timeout. Rate limiting and idempotency intentionally fail closed with HTTP 503 when Redis is unavailable.

## Operational notes

- The gateway uses `request.getRemoteAddr()` as the client identity for rate limiting. It does not trust client-supplied `X-Forwarded-For`; configure trusted-proxy handling before using forwarded addresses.
- The current management API only accepts header actions `ADD` and `REMOVE`; this patch implements exactly that contract (not `REPLACE`).
- `Idempotency-Key` is required only for POST requests on routes with `idempotencyEnabled=true`.
- The gateway currently returns a 502 JSON error if the upstream cannot be reached or times out.
- Run the service tests/build in an environment with Maven dependency access: `cd smart-gateway-service && ./mvnw test`.
