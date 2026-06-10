---
title: "Docker Configuration"
description: "Running the scraper in a Dockerized environment with n8n automation."
date: "2024-01-15"
pageOrder: 4
---

# Docker Configuration

The script is designed to run in a Docker environment, excellent for remote deployment and automation commands.

## What is Docker?

Docker is an open-source containerization platform that allows developers to package applications and their dependencies into a standardized unit called a container. Containers are lightweight, portable, and isolated environments that ensure applications run consistently across different systems.

<callout type="info" title="Windows Users">
Enable the following features:
1. Windows Hypervisor Platform
2. Virtual Machine Platform
3. Windows Subsystem for Linux (for Windows 10 Version 2004+, Build 19041+)
</callout>

Follow the official guide: [Get Docker Desktop](https://docs.docker.com/get-started/introduction/get-docker-desktop/)

## Fetch and Run a Pre-existing Package

After every build, GitHub Actions pushes the image to GHCR.io. It's a Debian system with all necessary packages preinstalled, configured to run n8n.

To see how it's built, refer to the sample `Dockerfile` and `docker-compose.yaml`. You'll only need to patch the env file and settings.json using the modify build command:

```bash
docker compose build
```

## Locally Create the Packages

To locally build the package, look at the `docker-compose` file. We use a Playwright image provided by Microsoft to build on top of it (slim Debian-based package).

### Required Packages

1. n8n
2. Python 3 with pip (streamlit, requests, playwright, python-dotenv, gspread)
3. npm packages: playwright, agentql, dotenv, plus Chrome and Chromium Playwright browsers

### Sample Dockerfile

```dockerfile
FROM mcr.microsoft.com/playwright:v1.58.0-jammy

# Install n8n (Node is already present)
RUN npm install -g n8n

# Install Python (minimal set)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

# Install Python deps
COPY requirements.txt /tmp/requirements.txt
RUN pip3 install --no-cache-dir -r /tmp/requirements.txt

# Install Node deps (for your scraper)
COPY package.json package-lock.json /tmp/
RUN cd /tmp && npm ci --omit=dev

# Security: create non-root user (matches n8n expectations)
RUN useradd -ms /bin/bash node
USER node
WORKDIR /workspace

# Assigns ownership of home dir to node
RUN mkdir -p /home/node/.n8n && chown -R node:node /home/node

# Explicit start (important when not using n8n image)
CMD ["n8n", "start"]
```

### Sample docker-compose.yml

```yaml
version: "3.8"
services:
  n8n:
    build:
    container_name: n8n
    restart: unless-stopped
    ports:
      - "5678:5678"
    environment:
      # Core
      - N8N_HOST=localhost
      - N8N_PORT=5678
      - N8N_PROTOCOL=http
      - WEBHOOK_URL=http://localhost:5678/
      - N8N_ALLOW_EXECUTION_COMMAND=true
      - N8N_EXECUTE_COMMAND_ENABLED=true
      - NODES_EXCLUDE=[]
      # Security
      - N8N_BASIC_AUTH_ACTIVE=true
      - N8N_BASIC_AUTH_USER=admin
      - N8N_BASIC_AUTH_PASSWORD=supersecure
      - N8N_ENCRYPTION_KEY=aKyNlTQDA3pe64KbQqQiOfMe08JPKzI8
      # Database
      - DB_TYPE=postgresdb
      - DB_POSTGRESDB_HOST=postgres
      - DB_POSTGRESDB_DATABASE=n8n
      - DB_POSTGRESDB_USER=n8n
      - DB_POSTGRESDB_PASSWORD=n8n
    volumes:
      - n8n-data:/home/node/.n8n
      - ./:/workspace
    working_dir: /workspace
    depends_on:
      - postgres

  postgres:
    image: postgres:15
    restart: unless-stopped
    environment:
      - POSTGRES_DB=n8n
      - POSTGRES_USER=n8n
      - POSTGRES_PASSWORD=n8n
    volumes:
      - postgres-data:/var/lib/postgresql/data

volumes:
  n8n-data:
  postgres-data:
```

<callout type="danger" title="Security Warning">
In the given configuration, we have allowed execution commands to be run via n8n. This is not recommended for production environments, especially when your n8n configuration is part of a shared system with mission critical resources. Only enable this on isolated environments.
</callout>

You can also choose to ignore the n8n automation environment and use the raw files in standalone mode.

## Build and Run

```bash
docker compose build
docker compose up
```

### Why Docker?

- No local dependency conflicts
- Consistent Playwright setup
- Ideal for CI/CD
