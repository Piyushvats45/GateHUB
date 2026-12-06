package com.example.gatehub.gateway.service;

import com.example.gatehub.gateway.dto.GatewayErrorResponse;
import com.example.gatehub.gateway.dto.GatewayRoute;
import com.example.gatehub.gateway.dto.HeaderRule;
import com.example.gatehub.gateway.exception.GatewayPolicyException;
import com.example.gatehub.gateway.modal.CompiledRoute;
import com.example.gatehub.gateway.modal.RateLimitResult;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class GatewayService {

    private static final Set<String> HOP_BY_HOP_HEADERS = Set.of(
            "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
            "te", "trailer", "transfer-encoding", "upgrade", "host", "content-length"
    );

    private final RouteRegistry routeRegistry;
    private final ObjectMapper objectMapper;
    private final RateLimitingService rateLimitingService;
    private final IdempotencyService idempotencyService;
    private final int defaultResponseTimeoutMs;

    public GatewayService(RouteRegistry routeRegistry,
                          ObjectMapper objectMapper,
                          RateLimitingService rateLimitingService,
                          IdempotencyService idempotencyService,
                          @Value("${gateway.proxy.default-response-timeout-ms:5000}") int defaultResponseTimeoutMs) {
        this.routeRegistry = routeRegistry;
        this.objectMapper = objectMapper;
        this.rateLimitingService = rateLimitingService;
        this.idempotencyService = idempotencyService;
        this.defaultResponseTimeoutMs = defaultResponseTimeoutMs;
    }

    public ResponseEntity<byte[]> handle(HttpServletRequest request) {
        String correlationId = correlationId(request);
        IdempotencyService.BeginResult reservation = null;
        try {
            Optional<CompiledRoute> matchedRoute = routeRegistry.find(request.getRequestURI());
            if (matchedRoute.isEmpty()) {
                return error(HttpStatus.NOT_FOUND, "No active route matches", correlationId, null);
            }

            CompiledRoute compiledRoute = matchedRoute.get();
            GatewayRoute route = compiledRoute.getGatewayRoute();
            if (route.getAllowedMethods() == null || !route.getAllowedMethods().contains(request.getMethod())) {
                HttpHeaders headers = new HttpHeaders();
                if (route.getAllowedMethods() != null) {
                    headers.setAllow(route.getAllowedMethods().stream()
                            .map(HttpMethod::valueOf).collect(java.util.stream.Collectors.toSet()));
                }
                return error(HttpStatus.METHOD_NOT_ALLOWED,
                        "HTTP Method is not allowed for this route", correlationId, headers);
            }

            RateLimitResult rateLimit = rateLimitingService.check(route, clientAddress(request));
            HttpHeaders policyHeaders = rateLimitHeaders(rateLimit);
            if (!rateLimit.isAllowed()) {
                policyHeaders.set(HttpHeaders.RETRY_AFTER,
                        String.valueOf(Math.max(rateLimit.getRetryAfterSeconds(), 1)));
                return error(HttpStatus.TOO_MANY_REQUESTS, "Rate limit exceeded", correlationId, policyHeaders);
            }


            byte[] requestBody = request.getInputStream().readAllBytes();
            if (route.isIdempotencyEnabled() && "POST".equalsIgnoreCase(request.getMethod())) {
                String key = request.getHeader("Idempotency-Key");
                if (key == null || key.isBlank() || key.length() > 200) {
                    return error(HttpStatus.BAD_REQUEST,
                            "A valid Idempotency-Key header is required for this route", correlationId, policyHeaders);
                }
                reservation = idempotencyService.begin(route.getOrganizationId(), route.getRouteId(),
                        key.trim(), fingerprint(request, requestBody));
                if (reservation.isConflict()) {
                    return error(HttpStatus.CONFLICT,
                            "Idempotency-Key was already used with a different request", correlationId, policyHeaders);
                }
                if (reservation.isInProgress()) {
                    HttpHeaders headers = new HttpHeaders();
                    headers.putAll(policyHeaders);
                    headers.set(HttpHeaders.RETRY_AFTER, "1");
                    return error(HttpStatus.CONFLICT,
                            "A request with this Idempotency-Key is still processing", correlationId, headers);
                }
                if (reservation.isReplay()) {
                    return replay(reservation.getCachedResponse(), correlationId, policyHeaders);
                }
            }

            HttpHeaders outboundHeaders = copyRequestHeaders(request);
            applyHeaderRules(outboundHeaders, route.getHeaderRules(), "REQUEST");
            outboundHeaders.set("X-Correlation-ID", correlationId);
            outboundHeaders.remove(HttpHeaders.HOST);
            outboundHeaders.remove(HttpHeaders.CONTENT_LENGTH);

            URI targetUri = targetUri(route, compiledRoute.getSourcePathPrefix(), request);
            int timeout = route.getResponseTimeoutMs() == null || route.getResponseTimeoutMs() <= 0
                    ? defaultResponseTimeoutMs : route.getResponseTimeoutMs();
            SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
            requestFactory.setConnectTimeout(Duration.ofMillis(timeout));
            requestFactory.setReadTimeout(Duration.ofMillis(timeout));

            RestClient client = RestClient.builder().requestFactory(requestFactory).build();
            HttpMethod method = HttpMethod.valueOf(request.getMethod());
            ProxyResponse upstream = client.method(method)
                    .uri(targetUri)
                    .headers(headers -> headers.putAll(outboundHeaders))
                    .body(requestBody)
                    .exchange((clientRequest, clientResponse) -> {
                        HttpHeaders responseHeaders = new HttpHeaders();
                        responseHeaders.putAll(clientResponse.getHeaders());
                        byte[] body = clientResponse.getBody().readAllBytes();
                        return new ProxyResponse(clientResponse.getStatusCode(), responseHeaders, body);
                    });

            HttpHeaders responseHeaders = sanitizeResponseHeaders(upstream.headers);
            applyHeaderRules(responseHeaders, route.getHeaderRules(), "RESPONSE");
            responseHeaders.putAll(policyHeaders);
            responseHeaders.set("X-Correlation-ID", correlationId);

            ResponseEntity<byte[]> response = ResponseEntity.status(upstream.status)
                    .headers(responseHeaders).body(upstream.body);

            if (reservation != null && reservation.isOwner() && upstream.status.value() < 500) {
                idempotencyService.complete(reservation, upstream.status.value(), responseHeaders, upstream.body);
            } else if (reservation != null && reservation.isOwner()) {
                idempotencyService.abandon(reservation);
            }
            return response;
        } catch (GatewayPolicyException exception) {
            if (reservation != null && reservation.isOwner()) {
                idempotencyService.abandon(reservation);
            }
            return error(exception.getStatus(), exception.getMessage(), correlationId, null);
        } catch (Exception exception) {
            if (reservation != null && reservation.isOwner()) {
                idempotencyService.abandon(reservation);
            }
            return error(HttpStatus.BAD_GATEWAY, "Unable to reach the configured upstream service",
                    correlationId, null);
        }
    }

    private ResponseEntity<byte[]> replay(IdempotencyService.CachedResponse cached,
                                          String correlationId, HttpHeaders policyHeaders) {
        HttpHeaders headers = new HttpHeaders();
        if (cached.headers != null) {
            cached.headers.forEach((name, values) -> {
                if (!isHopByHop(name) && !HttpHeaders.CONTENT_LENGTH.equalsIgnoreCase(name)) {
                    headers.put(name, new ArrayList<>(values));
                }
            });
        }
        headers.putAll(policyHeaders);
        headers.set("X-Correlation-ID", correlationId);
        headers.set("Idempotency-Replayed", "true");
        return ResponseEntity.status(HttpStatusCode.valueOf(cached.status)).headers(headers)
                .body(cached.body == null ? new byte[0] : cached.body);
    }

    private URI targetUri(GatewayRoute route, String sourcePrefix, HttpServletRequest request) {
        String requestPath = request.getRequestURI();
        String suffix = requestPath.startsWith(sourcePrefix)
                ? requestPath.substring(sourcePrefix.length()) : requestPath;
        String targetPrefix = route.getTargetPathPrefix() == null ? "/" : route.getTargetPathPrefix();
        String path = trimTrailingSlash(targetPrefix) + (suffix.startsWith("/") ? suffix : "/" + suffix);
        if (path.isEmpty()) path = "/";
        String query = request.getQueryString();
        URI baseUri = URI.create(route.getTargetBaseUrl());
        String basePath = trimTrailingSlash(baseUri.getRawPath());
        UriComponentsBuilder builder = UriComponentsBuilder.fromUri(baseUri)
                .replacePath(basePath + path)
                .replaceQuery(null)
                .fragment(null);
        if (query != null && !query.isBlank()) builder.query(query);
        return builder.build(true).toUri();
    }

    private HttpHeaders copyRequestHeaders(HttpServletRequest request) {
        HttpHeaders headers = new HttpHeaders();
        Enumeration<String> names = request.getHeaderNames();
        Set<String> connectionSpecific = new LinkedHashSet<>();
        if (names != null) {
            while (names.hasMoreElements()) {
                String name = names.nextElement();
                if ("Connection".equalsIgnoreCase(name)) {
                    Collections.list(request.getHeaders(name)).forEach(value -> {
                        for (String token : value.split(",")) connectionSpecific.add(token.trim().toLowerCase(Locale.ROOT));
                    });
                }
            }
        }
        names = request.getHeaderNames();
        if (names != null) {
            while (names.hasMoreElements()) {
                String name = names.nextElement();
                if (isHopByHop(name) || connectionSpecific.contains(name.toLowerCase(Locale.ROOT))) continue;
                headers.put(name, Collections.list(request.getHeaders(name)));
            }
        }
        return headers;
    }

    private HttpHeaders sanitizeResponseHeaders(HttpHeaders source) {
        HttpHeaders headers = new HttpHeaders();
        source.forEach((name, values) -> {
            if (!isHopByHop(name)) headers.put(name, new ArrayList<>(values));
        });
        headers.remove(HttpHeaders.CONTENT_LENGTH);
        return headers;
    }

    private void applyHeaderRules(HttpHeaders headers, List<HeaderRule> rules, String direction) {
        if (rules == null) return;
        for (HeaderRule rule : rules) {
            if (rule == null || rule.getDirection() == null || rule.getAction() == null
                    || !direction.equalsIgnoreCase(rule.getDirection())) continue;
            String name = rule.getHeaderName();
            if (name == null || name.isBlank() || isHopByHop(name)) continue;
            if ("REMOVE".equalsIgnoreCase(rule.getAction())) {
                headers.remove(name);
            } else if ("ADD".equalsIgnoreCase(rule.getAction()) && rule.getHeaderValue() != null) {
                headers.add(name, rule.getHeaderValue());
            }
        }
    }

    private boolean isHopByHop(String name) {
        return HOP_BY_HOP_HEADERS.contains(name.toLowerCase(Locale.ROOT));
    }

    private String clientAddress(HttpServletRequest request) {
        // Do not trust X-Forwarded-For unless a trusted-proxy policy is configured.
        return request.getRemoteAddr() == null ? "unknown" : request.getRemoteAddr();
    }

    private String fingerprint(HttpServletRequest request, byte[] body) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        digest.update(request.getMethod().getBytes(StandardCharsets.UTF_8));
        digest.update((byte) '\n');
        digest.update(request.getRequestURI().getBytes(StandardCharsets.UTF_8));
        digest.update((byte) '\n');
        if (request.getContentType() != null) {
            digest.update(request.getContentType().getBytes(StandardCharsets.UTF_8));
        }
        digest.update((byte) '\n');
        if (request.getQueryString() != null) digest.update(request.getQueryString().getBytes(StandardCharsets.UTF_8));
        digest.update((byte) '\n');
        digest.update(body);
        return HexFormat.of().formatHex(digest.digest());
    }

    private String trimTrailingSlash(String value) {
        if (value == null || value.isBlank() || "/".equals(value)) return "";
        int end = value.length();
        while (end > 1 && value.charAt(end - 1) == '/') end--;
        return value.substring(0, end);
    }

    private String correlationId(HttpServletRequest request) {
        String supplied = request.getHeader("X-Correlation-ID");
        if (supplied == null || supplied.isBlank() || supplied.length() > 128
                || supplied.chars().anyMatch(Character::isISOControl)) {
            return UUID.randomUUID().toString();
        }
        return supplied.trim();
    }

    private HttpHeaders rateLimitHeaders(RateLimitResult result) {
        HttpHeaders headers = new HttpHeaders();
        if (result.getLimit() > 0) {
            headers.set("X-RateLimit-Limit", String.valueOf(result.getLimit()));
            headers.set("X-RateLimit-Remaining", String.valueOf(result.getRemaining()));
        }
        return headers;
    }

    private ResponseEntity<byte[]> error(HttpStatus status, String message,
                                         String correlationId, HttpHeaders additionalHeaders) {
        GatewayErrorResponse response = new GatewayErrorResponse(status.value(), message,
                correlationId, LocalDateTime.now());
        HttpHeaders headers = new HttpHeaders();
        if (additionalHeaders != null) headers.putAll(additionalHeaders);
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-Correlation-ID", correlationId);
        try {
            return ResponseEntity.status(status).headers(headers)
                    .body(objectMapper.writeValueAsString(response).getBytes(StandardCharsets.UTF_8));
        } catch (Exception serializationException) {
            return ResponseEntity.status(status).headers(headers)
                    .body(("{\"status\":" + status.value() + ",\"message\":\"Gateway error\",\"correlationId\":\""
                            + correlationId + "\"}").getBytes(StandardCharsets.UTF_8));
        }
    }

    private record ProxyResponse(HttpStatusCode status, HttpHeaders headers, byte[] body) { }
}
