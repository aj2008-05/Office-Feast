# Office Feast – AI Agent Instructions

## 1. Project Overview

Office Feast is an AI-assisted office potluck management platform.

The application helps HR teams create potluck events, manage employee registrations and dish submissions, monitor food distribution, identify potential dietary conflicts, and obtain AI-assisted insights.

The approved project specification and architecture documentation are the source of truth for project requirements.

## 2. Technology Stack

The planned technology stack is:

- Frontend: React
- Backend: Python
- Backend hosting: AWS Lambda
- API: Amazon API Gateway
- Database: Amazon DynamoDB
- Authentication: Amazon Cognito
- Frontend hosting: AWS Amplify
- AI integration: Google Gemini API

Do not introduce additional major technologies or replace approved technologies without explicit approval.

## 3. Code Ownership

### Codex
Responsible for:
- `backend/`
- `infra/`

### Gemini / Antigravity
Responsible for:
- `frontend/`

### Shared areas
The following are controlled by the project owner:
- `AGENTS.md`
- `docs/`
- `.github/`
- Root-level project configuration
- Shared project-wide files

Agents may read the entire repository but must not modify files outside their assigned areas without explicit approval.

Agents may create tests within their assigned project areas. Changes to shared test infrastructure require approval.

## 4. Repository Inspection

Before starting any task, agents must:

1. Read this file.
2. Read the relevant project documentation.
3. Inspect the existing repository structure.
4. Inspect existing code before modifying it.
5. Check the current Git branch and working-tree status.
6. Identify dependencies and existing implementations relevant to the task.

Never assume that a planned feature has already been implemented.

## 5. Architecture and Design Approval

The project owner has final authority over architecture and technical decisions.

Agents must NOT independently:

- Change the approved application architecture.
- Change the database schema.
- Change API endpoints, request formats or response formats.
- Introduce major dependencies or technologies.
- Make backwards-incompatible changes.
- Change authentication or security architecture.

If a change is necessary:

1. Explain the problem.
2. Explain why the existing design is insufficient.
3. Propose the change.
4. Explain its impact on other components.
5. Wait for explicit approval before implementing it.

## 6. Documentation Rules

The project owner controls shared documentation.

Agents may read all documentation but must not directly modify approved shared documentation.

If documentation needs changing:

1. Identify the relevant document.
2. Explain the proposed change.
3. Provide the proposed content or changes.
4. Wait for approval.

Documentation must be agreed upon before changes affecting other components are implemented.

## 7. Dependency Installation and Local Commands

Agents are allowed to:

- Install necessary dependencies within their assigned project areas.
- Run Python scripts.
- Run local development servers.
- Execute frontend builds.
- Run unit and integration tests.
- Use local development tools.

However:

- Explain what significant dependencies are being installed and why.
- Avoid unnecessary dependencies.
- Report installation failures and test results.
- Do not introduce major technologies without approval.

## 8. AWS Restrictions

Agents must not create, modify or deploy real AWS resources without explicit approval.

This includes:

- Creating or deleting Lambda functions.
- Creating or modifying DynamoDB tables.
- Creating or modifying API Gateway resources.
- Creating Cognito user pools.
- Changing IAM roles or permissions.
- Deploying through AWS Amplify.
- Modifying live cloud infrastructure.

Agents may prepare infrastructure code and configuration files within their assigned areas, subject to the other project rules.

## 9. Git and Branch Management

The project owner controls all Git operations that change repository history or branch state.

Agents may:
- Inspect Git status.
- Inspect Git history.
- Inspect existing branches.
- Modify files on their assigned branch.

Agents must NOT perform the following without explicit approval:

- Commit.
- Push.
- Pull.
- Merge.
- Rebase.
- Switch branches.
- Create or delete branches.
- Reset or rewrite repository history.

Never use destructive Git commands or force-push.

## 10. Code Quality Standards

Code must be:

- Readable and understandable to beginner developers.
- Modular and maintainable.
- Secure and reliable.
- Written using meaningful variable, function and class names.
- Consistent with the existing project structure.

Avoid:
- Unnecessary abstractions.
- Overengineering.
- Unnecessarily complicated shortcuts.
- Duplicate implementations.
- Unnecessary dependencies.

Use appropriate engineering practices even when the implementation is beginner-friendly.

Add comments for complex or non-obvious logic.

Never sacrifice security or correctness for simplicity.

## 11. Existing Code Protection

- Inspect existing implementations before modifying them.
- Preserve working functionality.
- Do not delete or overwrite working implementations without approval.
- Explain substantial refactoring before performing it.
- Backwards-incompatible changes require explicit approval.
- Avoid modifying unrelated files.

## 12. Error Handling and Blockers

Agents may independently fix ordinary coding errors, syntax errors and implementation bugs within their assigned areas.

However, stop and report when encountering:

- Architectural problems.
- Security concerns.
- Conflicting requirements.
- Database or API design problems.
- Major technical limitations.
- Changes affecting the other agent's work.

Explain the issue and propose possible solutions. Wait for the project owner's decision before changing the approved plan.

## 13. Agent Coordination

Codex and Gemini must coordinate through the shared repository and approved documentation.

- Follow the same approved API contract.
- Follow the same approved database schema.
- Do not independently invent API endpoints or data structures.
- Read relevant existing code before integrating.
- Never modify the other agent's assigned files.
- Propose cross-component changes and wait for approval.

## 14. Security Requirements

- Never hardcode API keys, passwords or AWS credentials.
- Never commit secrets or `.env` files.
- Keep Gemini API calls on the Python backend.
- Never expose private API keys in React frontend code.
- Validate and sanitise incoming data.
- Apply appropriate authentication and authorisation.
- Do not treat declared allergen information as proof that food is safe.
- Do not expose sensitive employee information unnecessarily.

## 15. Completion Reports

After every task, provide a detailed report containing:

1. Task completed.
2. Files created.
3. Files modified.
4. Functionality implemented.
5. Dependencies installed and reasons.
6. Tests performed.
7. Test results.
8. Known bugs or incomplete work.
9. Instructions to run and test the implementation.
10. Decisions or changes requiring approval.

Do not claim that something works unless it has been tested or clearly identify it as untested.

## 16. Final Rule

The project owner has final authority over:

- Requirements.
- Architecture.
- Database design.
- API design.
- Shared documentation.
- Cross-component changes.
- AWS operations.
- Git operations.

When uncertain, inspect first, explain the uncertainty, and ask before making a decision that changes the approved project direction.