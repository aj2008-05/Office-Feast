# Office Feast

Office Feast is a planned AI-assisted office potluck management platform. HR teams manage events and review contributions. Employees use public event links to RSVP and optionally submit dishes.

## Working across two agents

Codex owns `backend/` and `infra/`. Gemini / Antigravity owns `frontend/`. The project owner controls shared files. Check [AGENTS.md](AGENTS.md) before starting work.

Start with the [integration reference](docs/API_CONTRACT.md#11-integration-reference). It defines the 19 API operations and their JSON shapes. Both agents should use the [shared scenarios](docs/TESTING_PLAN.md#14-shared-contract-scenarios) before connecting the app.

| Responsibility | Antigravity | Codex |
|---|---|---|
| Authentication | Cognito managed login, callbacks and session handling | Verify access tokens, HR membership and resource relationships |
| Registration | Render the public form in office time and handle errors | Validate the submission, enforce capacity and save it atomically |
| Dashboard | Fetch every page, join by ID and export CSV | Return complete records and consistent pagination |
| Analysis | Display timestamps, stale warnings and summaries | Calculate findings, retain runs and track changes |
| Verification | Exercise React mocks with synthetic data | Exercise Python handlers with equivalent fixtures |

Before starting a feature, compare the revision of these documents in both checkouts. Use the [project specification](docs/PROJECT_SPEC.md) for product rules, the API contract for request and response fields and the [schema](docs/DATABASE_SCHEMA.md) for storage. Keep internal database fields out of mocks. Report any new conflict to the owner before changing shared behaviour.

## Project documents

| Document | Use it for |
|---|---|
| [Project specification](docs/PROJECT_SPEC.md) | MVP scope, roles and workflows |
| [System architecture](docs/ARCHITECTURE.md) | Service responsibilities and access controls |
| [API contract](docs/API_CONTRACT.md) | HTTP operations, examples, errors and pagination |
| [Database schema](docs/DATABASE_SCHEMA.md) | DynamoDB records, relationships and indexes |
| [Development plan](docs/DEVELOPMENT_PLAN.md) | Project phases and delivery priorities |
| [Testing plan](docs/TESTING_PLAN.md) | Test cases and acceptance criteria |
| [Agent instructions](AGENTS.md) | Ownership and approval requirements |
