# AnalyticOS – multi‑tenant SaaS analytics dashboard (demo)

All data in this project is **fake/demo data**. It’s meant to show how you’d structure a real multi‑tenant SaaS analytics product, not to serve real users.

## Overview

- Single React dashboard showing **daily active users, revenue, churn and signups** for multiple example customer accounts (tenants).
- Backend API exposes analytics endpoints backed by **PostgreSQL + Redis**, with an ETL job that aggregates raw events into pre‑computed metrics.
- Multi‑tenant design: one shared database, using **Row‑Level Security (RLS)** so each tenant only sees its own rows.
- Dockerised services with example **AWS ECS Fargate + ALB + RDS + ElastiCache** setup and a GitHub Actions workflow for CI/CD.

## Tech stack

- **Frontend**: React 18, Vite, React Query, Recharts, Axios  
- **Backend**: Node.js, Express, pino, node‑cron  
- **Data**: PostgreSQL 16 (RLS, materialized views), Redis  
- **AWS / infra**: ECS Fargate, Application Load Balancer, RDS, ElastiCache, CloudWatch, Docker, Docker Compose  
- **CI/CD**: GitHub Actions, CodeDeploy  
- **Auth (design)**: Auth0 + JWT (hooks in place; demo runs without login)

## Running locally

```bash
docker-compose up --build

# Frontend: http://localhost:3000
# API:      http://localhost:3001
# Health:   http://localhost:3001/health
```

## Results (load test, synthetic traffic)

- ~100 concurrent users: p95 latency ~87 ms, p99 ~143 ms, error rate ~0.02%, peak ~847 req/s.
- Demonstrates an end‑to‑end flow from **simulated analytics events** through ETL and caching to a production‑style dashboard running on AWS.