# Office Feast backend

The first workflow covers creating a Draft or Open event, reading HR event details, changing status, displaying public details and registering with optional dishes. See the [API contract](../docs/API_CONTRACT.md#operations). Other operations are pending.

## Run locally

Use Python 3.12. In PowerShell from the repository root, set up the environment once.

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

From the backend folder, run the offline workflow or the entire test suite.

```powershell
.\.venv\Scripts\python.exe -m pytest -p no:cacheprovider -v tests/test_workflow.py::test_event_to_registration
.\.venv\Scripts\python.exe -m pytest -p no:cacheprovider -q
```

Tests invoke the handler in process with synthetic API Gateway requests, a versioned in-memory test store and a mocked DynamoDB client. No AWS credentials or network connections are needed for tests.

## Lambda integration

The handler path is `office_feast.handler.lambda_handler` with this directory as the package root and dependencies from `requirements.txt`. Use HTTP API payload format 2.0 with explicit route keys matching the contract. Restrict invocation to the intended API Gateway. Every HR route requires the configured Cognito JWT authoriser to verify the issuer, client, signature and expiry before Lambda receives the request. The handler trusts the gateway's verified claims and checks token use, client and group membership. Never forward client-supplied authoriser context.

| Variable | Purpose |
|---|---|
| `COGNITO_CLIENT_ID` | Expected app client. HR access fails closed if unset. |
| `EVENTS_TABLE` | Defaults to `Events` |
| `REGISTRATIONS_TABLE` | Defaults to `Registrations` |
| `DISHES_TABLE` | Defaults to `Dishes` |

The Lambda entry point uses real DynamoDB. Use the tests for offline execution. Cloud configuration, deployment and live verification are separate steps requiring owner approval.
