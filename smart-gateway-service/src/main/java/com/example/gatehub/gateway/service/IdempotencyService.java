package com.example.gatehub.gateway.service;

import com.example.gatehub.gateway.exception.GatewayPolicyException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class IdempotencyService {

    private static final String PROCESSING_PREFIX = "PROCESSING:";

    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;
    private final Duration ttl;

    public IdempotencyService(StringRedisTemplate redisTemplate,
                              ObjectMapper objectMapper,
                              @Value("${gateway.idempotency.ttl:24h}") Duration ttl) {
        this.redisTemplate = redisTemplate;
        this.objectMapper = objectMapper;
        this.ttl = ttl;
    }

    /** Atomically reserves an idempotency key or returns the response already stored for it. */
    public BeginResult begin(Long organizationId, String routeId, String idempotencyKey,
                             String requestFingerprint) {
        String redisKey = redisKey(organizationId, routeId, idempotencyKey);
        String processingValue = PROCESSING_PREFIX + requestFingerprint;
        try {
            Boolean acquired = redisTemplate.opsForValue().setIfAbsent(redisKey, processingValue, ttl);
            if (Boolean.TRUE.equals(acquired)) {
                return BeginResult.owner(redisKey, requestFingerprint);
            }

            String existing = redisTemplate.opsForValue().get(redisKey);
            if (existing == null) {
                // The key expired between SETNX and GET. Try once more to acquire it.
                acquired = redisTemplate.opsForValue().setIfAbsent(redisKey, processingValue, ttl);
                if (Boolean.TRUE.equals(acquired)) {
                    return BeginResult.owner(redisKey, requestFingerprint);
                }
                existing = redisTemplate.opsForValue().get(redisKey);
            }
            if (existing == null) {
                throw unavailable();
            }
            if (existing.startsWith(PROCESSING_PREFIX)) {
                String existingFingerprint = existing.substring(PROCESSING_PREFIX.length());
                if (!existingFingerprint.equals(requestFingerprint)) {
                    return BeginResult.conflict();
                }
                return BeginResult.inProgress();
            }

            CachedResponse cached = objectMapper.readValue(existing, CachedResponse.class);
            if (!requestFingerprint.equals(cached.requestFingerprint)) {
                return BeginResult.conflict();
            }
            return BeginResult.replay(cached);
        } catch (GatewayPolicyException exception) {
            throw exception;
        } catch (Exception exception) {
            throw unavailable();
        }
    }

    /** Stores a completed response. Only the request that acquired the reservation can complete it. */
    public void complete(BeginResult reservation, int status, HttpHeaders headers, byte[] body) {
        if (reservation == null || !reservation.owner) {
            return;
        }
        try {
            CachedResponse cached = new CachedResponse();
            cached.requestFingerprint = reservation.requestFingerprint;
            cached.status = status;
            cached.headers = new LinkedHashMap<>();
            headers.forEach((name, values) -> cached.headers.put(name, new ArrayList<>(values)));
            cached.body = body == null ? new byte[0] : body;
            redisTemplate.opsForValue().set(reservation.redisKey,
                    objectMapper.writeValueAsString(cached), ttl);
        } catch (Exception exception) {
            // A successful upstream response must not be replaced by a cache-write error.
            // The reservation naturally expires after the configured TTL.
        }
    }

    public void abandon(BeginResult reservation) {
        if (reservation == null || !reservation.owner) {
            return;
        }
        try {
            String current = redisTemplate.opsForValue().get(reservation.redisKey);
            String expected = PROCESSING_PREFIX + reservation.requestFingerprint;
            if (expected.equals(current)) {
                redisTemplate.delete(reservation.redisKey);
            }
        } catch (Exception ignored) {
            // TTL is the fallback cleanup mechanism.
        }
    }

    private String redisKey(Long organizationId, String routeId, String idempotencyKey) {
        return "gateway:idempotency:" + organizationId + ":" + routeId + ":" + idempotencyKey;
    }

    private GatewayPolicyException unavailable() {
        return new GatewayPolicyException(HttpStatus.SERVICE_UNAVAILABLE,
                "Idempotency storage is temporarily unavailable", "POLICY_UNAVAILABLE");
    }

    public static final class BeginResult {
        private final boolean owner;
        private final boolean conflict;
        private final boolean inProgress;
        private final String redisKey;
        private final String requestFingerprint;
        private final CachedResponse cachedResponse;

        private BeginResult(boolean owner, boolean conflict, boolean inProgress,
                            String redisKey, String requestFingerprint, CachedResponse cachedResponse) {
            this.owner = owner;
            this.conflict = conflict;
            this.inProgress = inProgress;
            this.redisKey = redisKey;
            this.requestFingerprint = requestFingerprint;
            this.cachedResponse = cachedResponse;
        }
        static BeginResult owner(String key, String fingerprint) {
            return new BeginResult(true, false, false, key, fingerprint, null);
        }
        static BeginResult conflict() { return new BeginResult(false, true, false, null, null, null); }
        static BeginResult inProgress() { return new BeginResult(false, false, true, null, null, null); }
        static BeginResult replay(CachedResponse response) {
            return new BeginResult(false, false, false, null, null, response);
        }
        public boolean isOwner() { return owner; }
        public boolean isConflict() { return conflict; }
        public boolean isInProgress() { return inProgress; }
        public boolean isReplay() { return cachedResponse != null; }
        public CachedResponse getCachedResponse() { return cachedResponse; }
    }

    public static final class CachedResponse {
        public String requestFingerprint;
        public int status;
        public Map<String, List<String>> headers = new LinkedHashMap<>();
        public byte[] body = new byte[0];
        public CachedResponse() { }
    }
}
