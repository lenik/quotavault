# Generated/maintained by wmm ize — targets mirror package.json scripts.
# Targets with colons are escaped (make 'dev:web' or make dev\:web).
SHELL := /bin/bash
.PHONY: dev build lint dev\:backend dev\:web build\:backend build\:web db\:generate db\:migrate db\:deploy db\:seed db\:push db\:migrate\:dev db\:studio lint\:worldman start\:backend up down restart update deploy upload-db download-db

ROOT := $(CURDIR)
COMPOSE := docker compose --project-directory $(ROOT) -f $(ROOT)/docker/docker-compose.yml
-include $(ROOT)/.env

dev:
	pnpm run dev

build:
	pnpm run build

lint:
	pnpm run lint

dev\:backend:
	pnpm run dev:backend

dev\:web:
	pnpm run dev:web

build\:backend:
	pnpm run build:backend

build\:web:
	pnpm run build:web

db\:generate:
	pnpm run db:generate

db\:migrate:
	pnpm run db:migrate

db\:deploy:
	pnpm run db:deploy

db\:seed:
	pnpm run db:seed

db\:push:
	pnpm run db:push

db\:migrate\:dev:
	pnpm run db:migrate:dev

db\:studio:
	pnpm run db:studio

lint\:worldman:
	pnpm run lint:worldman

start\:backend:
	pnpm run start:backend

up:
	$(COMPOSE) up -d --build --remove-orphans

down:
	-$(COMPOSE) down

restart:
	$(MAKE) down
	$(MAKE) up

# git pull → (exit if unchanged) → pnpm install → db:migrate → down → up
# Progress + EST on stdout; full step logs dumped only on failure.
update:
	@$(ROOT)/scripts/update.sh

# Build image + SPA, load on DEPLOY_TARGET host, sync www/, restart instance.
# DEPLOY_TARGET=host:/absolute/instance/dir (e.g. s1:/home/instance/quotavault.1)
deploy:
	@$(ROOT)/scripts/deploy.sh

# Overwrite remote instance data/ with local data/ (stops remote backend briefly).
upload-db:
	@$(ROOT)/scripts/sync-db.sh upload

# Overwrite local data/ with remote instance data/.
download-db:
	@$(ROOT)/scripts/sync-db.sh download
