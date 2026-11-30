# QuotaVault API


<!-- worldman-api-index
# alias METHOD /path
GET /api/accounts
POST /api/accounts
GET /api/admin/users
POST /api/auth/login
POST /api/auth/logout
GET /api/auth/me
POST /api/auth/register
GET /api/auth/session
GET /api/dicts/categories
POST /api/dicts/categories
GET /api/dicts/providers
POST /api/dicts/providers
GET /api/dicts/subscriptions
POST /api/dicts/subscriptions
POST /api/import/accounts
GET /api/import/templates/:kind
POST /api/import/usage
DELETE /api/settings/api-token
POST /api/settings/api-token
DELETE /api/settings/avatar
POST /api/settings/avatar
PATCH /api/settings/profile
GET /api/usage
POST /api/usage
PATCH /api/usage/quota
GET /api/usage/stats
accounts GET /api/v1/accounts
route GET /api/v1/route
usage POST /api/v1/usage
health GET /health
-->

## Health

| Method | Path | Auth | Body | Errors |
|--------|------|------|------|--------|
| GET | /health | no | — | — |

## Auth

| Method | Path | Auth | Body | Errors |
|--------|------|------|------|--------|
| POST | /api/auth/register | no | username, password, displayName? | 400 |
| POST | /api/auth/login | no | username, password | 401 |
| POST | /api/auth/logout | session | — | — |
| GET | /api/auth/me | session | — | 401 |
| GET | /api/auth/session | session | — | 401 |

## Accounts

| Method | Path | Auth | Body | Errors |
|--------|------|------|------|--------|
| GET | /api/accounts | session | — | — |
| GET | /api/accounts/:id | session | — | 404 |
| POST | /api/accounts | session | alias, categoryId?, providerId?, … | 400 |
| PATCH | /api/accounts/:id | session | partial account fields | 404 |
| DELETE | /api/accounts/:id | session | — | 404 |
| POST | /api/accounts/:id/usage | session | mode, amount | 404 |
| POST | /api/accounts/:id/checkin | session | quotas?, note? | 404 |
| POST | /api/accounts/:id/reveal/:field | session | — | 400/404 |
| POST | /api/accounts/:id/avatar | session | original, icon | 400/404 |
| DELETE | /api/accounts/:id/avatar | session | — | 404 |

## Usage

| Method | Path | Auth | Body | Errors |
|--------|------|------|------|--------|
| GET | /api/usage | session | yearMonth?, accountId? | — |
| GET | /api/usage/stats | session | yearMonth? | — |
| POST | /api/usage | session | accountId, mode, amount, yearMonth? | 404 |
| PATCH | /api/usage/quota | session | accountId, yearMonth, quotaTotal | 404 |

## Dictionaries

| Method | Path | Auth | Body | Errors |
|--------|------|------|------|--------|
| GET | /api/dicts/categories | session | all? | — |
| POST | /api/dicts/categories | session | name, color?, colorDerived? | 400 |
| PATCH | /api/dicts/categories/:id | session | name?, color?, … | 404 |
| DELETE | /api/dicts/categories/:id | session | — | 404 |
| GET | /api/dicts/providers | session | all?, categoryId? | — |
| POST | /api/dicts/providers | session | name, categoryId, … | 400 |
| PATCH | /api/dicts/providers/:id | session | name?, quotaDefs?, … | 404 |
| DELETE | /api/dicts/providers/:id | session | — | 404 |
| POST | /api/dicts/providers/:id/icon | session | mime, data | 400/404 |
| DELETE | /api/dicts/providers/:id/icon | session | — | 404 |
| GET | /api/dicts/providers/:code/icon | no/session | — | 404 |
| GET | /api/dicts/subscriptions | session | all?, providerId? | — |
| POST | /api/dicts/subscriptions | session | name, providerId, fee?, … | 400 |
| PATCH | /api/dicts/subscriptions/:id | session | partial | 404 |
| DELETE | /api/dicts/subscriptions/:id | session | — | 404 |

## Settings / Admin

| Method | Path | Auth | Body | Errors |
|--------|------|------|------|--------|
| PATCH | /api/settings/profile | session | displayName?, locale?, themeId?, timezone?, email? | — |
| POST | /api/settings/avatar | session | original, icon | 400 |
| DELETE | /api/settings/avatar | session | — | — |
| POST | /api/settings/api-token | session | — | — |
| DELETE | /api/settings/api-token | session | — | — |
| GET | /api/admin/users | admin | — | 403 |
| POST | /api/admin/users/:code/disable | admin | disabled | 400/404 |

## Import

| Method | Path | Auth | Body | Errors |
|--------|------|------|------|--------|
| POST | /api/import/accounts | session | csv/rows | 400 |
| POST | /api/import/usage | session | csv/rows | 400 |
| GET | /api/import/templates/:kind | session | — | 404 |

## External v1 (API token)

| Method | Path | Auth | Body | Errors |
|--------|------|------|------|--------|
| GET | /api/v1/accounts | bearer | — | 401 |
| GET | /api/v1/route | bearer | — | 401 |
| POST | /api/v1/usage | bearer | accountId?, amount, mode? | 401/404 |

## Undocumented routes (wmm ize)

Fastify registrations not found in the tables above. Move each row
into the right section, then delete this heading. `wmm ize` refreshes it.

| Method | Path | Auth | Source |
|--------|------|------|--------|
| GET | `/api/accounts` | — | routes/accounts.ts:18 |
| POST | `/api/accounts` | — | routes/accounts.ts:31 |
| GET | `/api/admin/users` | — | routes/settings.ts:130 |
| POST | `/api/auth/login` | — | routes/auth.ts:43 |
| POST | `/api/auth/logout` | — | routes/auth.ts:56 |
| GET | `/api/auth/me` | — | routes/auth.ts:62 |
| POST | `/api/auth/register` | — | routes/auth.ts:18 |
| GET | `/api/auth/session` | — | routes/auth.ts:67 |
| GET | `/api/dicts/categories` | — | routes/dicts.ts:24 |
| POST | `/api/dicts/categories` | — | routes/dicts.ts:31 |
| GET | `/api/dicts/providers` | — | routes/dicts.ts:79 |
| POST | `/api/dicts/providers` | — | routes/dicts.ts:89 |
| GET | `/api/dicts/subscriptions` | — | routes/dicts.ts:183 |
| POST | `/api/dicts/subscriptions` | — | routes/dicts.ts:193 |
| POST | `/api/import/accounts` | — | routes/import.ts:46 |
| GET | `/api/import/templates/:kind` | — | routes/import.ts:75 |
| POST | `/api/import/usage` | — | routes/import.ts:60 |
| DELETE | `/api/settings/api-token` | — | routes/settings.ts:125 |
| POST | `/api/settings/api-token` | — | routes/settings.ts:120 |
| DELETE | `/api/settings/avatar` | — | routes/settings.ts:74 |
| POST | `/api/settings/avatar` | — | routes/settings.ts:37 |
| PATCH | `/api/settings/profile` | — | routes/settings.ts:20 |
| GET | `/api/usage` | — | routes/usage.ts:10 |
| POST | `/api/usage` | — | routes/usage.ts:25 |
| PATCH | `/api/usage/quota` | — | routes/usage.ts:55 |
| GET | `/api/usage/stats` | — | routes/usage.ts:20 |
| GET | `/api/v1/accounts` | — | routes/v1.ts:10 |
| GET | `/api/v1/route` | — | routes/v1.ts:33 |
| POST | `/api/v1/usage` | — | routes/v1.ts:64 |
| GET | `/health` | — | app.ts:31 |
