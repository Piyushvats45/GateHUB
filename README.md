# GateHub – Smart API Gateway

A multi-tenant API Gateway built with **Spring Boot, Java, Redis, Kafka, MySQL, and React**. GateHub provides centralized API management, secure request routing, rate limiting, idempotency, and real-time access analytics through a dedicated dashboard.

## Overview

GateHub is designed to act as a centralized entry point between clients and backend services. Instead of allowing clients to communicate directly with multiple backend APIs, requests pass through the gateway, where authentication, authorization, routing, and other policies are applied.

The platform follows a three-service architecture:

- **API Management Service:** Manages organizations, users, API routes, and JWT-based authentication.
- **Smart Gateway Service:** Handles incoming requests, validates access, applies gateway policies, and forwards requests to upstream services.
- **Analytics Service:** Processes gateway access events, stores analytics data, and provides usage insights through REST APIs.

A separate React dashboard allows users to monitor API traffic and usage.

## Architecture

```text
                  CLIENT APPLICATION
                         |
                         |
                   JWT Authentication
                         |
                         v
              API MANAGEMENT SERVICE
                  (Spring Boot)
                         |
                Route Configuration
                         |
                         v
                  SMART GATEWAY
                  (Spring Boot)
                         |
          +--------------+--------------+
          |              |              |
          v              v              v
       Security       Redis         Route Lookup
       Validation     Rate Limit    & Policies
          |              |              |
          +--------------+--------------+
                         |
                  Request Forwarding
                         |
                         v
                 UPSTREAM SERVICES
                         |
                         v
                  Access Events
                         |
                         v
                       Kafka
                         |
                         v
                 ANALYTICS SERVICE
                   (Spring Boot)
                         |
                         v
                      MySQL
                         |
                         v
                ANALYTICS REST APIs
                         |
                         v
                 REACT DASHBOARD
```

## Key Features

### 1. Centralized API Management
- Centralized management of API routes and configurations.
- Organization-based route ownership.
- JWT-based authentication.
- Role-based access control.
- Separate control plane and data plane architecture.

### 2. Smart API Gateway
- Dynamic request routing to upstream services.
- HTTP method validation.
- Request and response header management.
- Correlation ID generation and propagation.
- Configurable connection and request timeouts.
- Standardized error handling.
- Upstream failure handling.

### 3. Security and Tenant Isolation
- Stateless JWT authentication using Spring Security.
- Role-based authorization for tenant administrators and platform administrators.
- Organization-level authorization.
- Upstream URL validation to reduce SSRF risks.
- Private and loopback destination blocking by default.
- Optional upstream hostname allowlisting.
- Redirect following disabled to prevent destination-validation bypasses.

### 4. Rate Limiting
Redis is used to maintain rate-limit state and enforce configured request limits.

This helps protect upstream services from excessive traffic and supports controlled API usage.

### 5. Idempotency
The gateway supports idempotency for configured POST routes.

- Clients provide an `Idempotency-Key` header.
- Redis stores idempotency reservations and completed responses.
- Request fingerprints prevent reuse of the same key with different request data.
- Concurrent duplicate requests receive an HTTP 409 response.
- Completed responses can be replayed for repeated requests.
- Configurable retention period, with a default of 24 hours.

### 6. Event-Driven Analytics
Apache Kafka connects the gateway and analytics service.

- The gateway publishes access events after processing requests.
- Kafka transports events asynchronously.
- The analytics service consumes events.
- MongoDB stores access-event records.
- Event UUIDs help prevent duplicate persistence during message redelivery.

Each access event includes information such as organization, route, HTTP method, response status, latency, outcome, correlation ID, and timestamp.

### 7. Analytics Dashboard
A React-based dashboard provides API usage insights, including:

- Total API requests.
- Successful and failed requests.
- Average response latency.
- Traffic over time.
- Route-wise API usage.

The dashboard communicates with the management and analytics services through REST APIs.

## Technology Stack

| Category | Technologies |
|---|---|
| Backend | Java 21, Spring Boot |
| Security | Spring Security, JWT |
| API Gateway | Spring Boot, Java HttpClient |
| Database | MySQL, MongoDB |
| Caching & Rate Limiting | Redis |
| Messaging | Apache Kafka |
| Frontend | React.js, Vite, CSS |
| Build Tool | Maven |
| Infrastructure | Docker, Docker Compose |
| API Communication | REST APIs |

## Project Structure

```text
API-GATEWAY/
│
├── api-management-service/
│   └── src/
│       ├── main/
│       └── test/
│
├── smart-gateway-service/
│   └── src/
│       ├── main/
│       └── test/
│
├── analytics-service/
│   └── src/
│       ├── main/
│       └── test/
│
├── frontend/
│   ├── src/
│   │   ├── main.jsx
│   │   └── style.css
│   ├── index.html
│   └── package.json
│
├── compose.yml
├── .env.example
├── .gitignore
├── README.md
```


## API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/login` | Authenticate user and obtain JWT |

### Analytics

All analytics endpoints require a valid JWT.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/analytics/summary` | Retrieve API usage summary |
| GET | `/api/analytics/routes` | Retrieve route-wise usage statistics |
| GET | `/api/analytics/timeline` | Retrieve API traffic over time |

Optional query parameters:

- `from`: Start timestamp in ISO-8601 format.
- `to`: End timestamp in ISO-8601 format.
- `organizationId`: Organization filter available to platform administrators.

The default analytics range is the last 24 hours, with a maximum range of 31 days. Tenant administrators are always restricted to their own organization.

## Request Processing Flow

1. A client sends an HTTP request to the Smart Gateway with a JWT.
2. Spring Security validates the token and user role.
3. The gateway identifies the requested API route.
4. Organization-level authorization is checked.
5. The configured HTTP method and rate-limit policies are enforced.
6. Idempotency is checked when enabled for the route.
7. Request headers and upstream URL are validated.
8. The gateway forwards the request to the upstream service.
9. The upstream response is returned to the client.
10. An access event is published to Kafka.
11. The Analytics Service consumes the event and stores it in MongoDB.
12. The React dashboard retrieves analytics through REST APIs.

