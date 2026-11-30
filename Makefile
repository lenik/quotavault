# Generated/maintained by wmm ize — targets mirror package.json scripts.
# Targets with colons are escaped (make 'dev:web' or make dev\:web).
.PHONY: dev build lint dev\:backend dev\:web build\:backend build\:web db\:generate db\:migrate db\:deploy db\:seed db\:push db\:migrate\:dev db\:studio lint\:worldman start\:backend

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
