# Office Feast backend

All 19 [API operations](../docs/API_CONTRACT.md#operations) have Python handlers. Local tests exercise event lifecycle, registrations, dishes, analysis, alerts, pagination and the assistant. Live integrations are unverified.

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

Tests invoke the handler in process with synthetic API Gateway requests, a versioned in-memory test store, Moto DynamoDB tables and mocked Gemini HTTPS responses. No AWS credentials or network connections are needed for tests.

## Lambda integration

The handler path is `office_feast.handler.lambda_handler` with this directory as the package root and dependencies from `requirements.txt`. Use HTTP API payload format 2.0 with explicit route keys matching the contract. Restrict invocation to the intended API Gateway. Every HR route requires the configured Cognito JWT authoriser to verify the issuer, client, signature and expiry before Lambda receives the request. The handler trusts the gateway's verified claims and checks token use, client and group membership. Never forward client-supplied authoriser context.

| Variable | Purpose |
|---|---|
| `COGNITO_CLIENT_ID` | Expected app client. HR access fails closed if unset. |
| `EVENTS_TABLE` | Defaults to `Events` |
| `REGISTRATIONS_TABLE` | Defaults to `Registrations` |
| `DISHES_TABLE` | Defaults to `Dishes` |
| `ANALYSIS_RESULTS_TABLE` | Defaults to `AnalysisResults` |
| `PAGE_TOKEN_SECRET` | Private random signing secret of at least 32 characters shared by all Lambda instances. Rotating it invalidates outstanding page tokens. |
| `GEMINI_API_KEY` | Backend-only Gemini credential |
| `GEMINI_MODEL` | Enabled Gemini model ID without the models/ prefix |

Use secure configuration for secrets. Never include credentials in source, logs or frontend settings. Provide a verified Cognito subject claim for pagination. Set up access to the four tables for consistent reads, scans, conditional writes, transactions and batch cleanup. The implementation uses complete table scans and in-memory sorting for small MVP datasets. Benchmark before increasing dataset size.

The assistant maps questions to supported topics locally and sends aggregate data and generated summaries only. Unknown topics fall back to an overview. Responses are advisory. Verify managed login, gateway authorisation, pagination, table permissions, throttling, timeout settings and model availability in an authorised environment before deployment.

The Lambda entry point uses real DynamoDB. Use the tests for offline execution. Cloud configuration, deployment and live verification are separate steps requiring owner approval.
