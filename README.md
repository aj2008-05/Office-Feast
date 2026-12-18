# Office Feast

Office Feast is a planned AI-assisted office potluck management platform. HR teams manage events and review contributions. Employees use public event links to RSVP and optionally submit dishes.

## Working across two agents

Codex owns `backend/` and `infra/`. Gemini / Antigravity owns `frontend/`. The project owner controls shared files. Check [AGENTS.md](AGENTS.md) before starting work.

Use the same [field values](docs/PROJECT_SPEC.md#53-dish-submission) and [API contract](docs/API_CONTRACT.md) in React mocks, Python handlers and tests. Check [open decisions](docs/API_CONTRACT.md#11-open-decisions-for-the-project-owner) before integrating a feature. Agree on any missing contract details with the owner and update the shared documents before either agent implements them.

## Project documents

| Document | Use it for |
|---|---|
| [Project specification](docs/PROJECT_SPEC.md) | MVP scope, roles and workflows |
| [System architecture](docs/ARCHITECTURE.md) | Service responsibilities and access controls |
| [API contract](docs/API_CONTRACT.md) | HTTP operations, examples and open integration questions |
| [Database schema](docs/DATABASE_SCHEMA.md) | DynamoDB records, relationships and indexes |
| [Development plan](docs/DEVELOPMENT_PLAN.md) | Project phases and delivery priorities |
| [Testing plan](docs/TESTING_PLAN.md) | Test cases and acceptance criteria |
| [Agent instructions](AGENTS.md) | Ownership and approval requirements |
