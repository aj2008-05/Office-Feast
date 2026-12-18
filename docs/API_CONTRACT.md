# Office Feast — API Contract

## 1. Overview

Office Feast uses Amazon API Gateway to expose HTTP endpoints that communicate with the Python backend running on AWS Lambda.

The React frontend sends HTTP requests to API Gateway. API Gateway forwards the requests to Lambda, which processes them and communicates with DynamoDB or Gemini when required.

### Request Flow

    React Frontend
          |
          | HTTP Request
          v
    Amazon API Gateway
          |
          v
    AWS Lambda (Python Backend)
          |
          +------ Amazon DynamoDB
          |
          +------ Google Gemini API

The frontend must never communicate directly with DynamoDB or Gemini.

## 2. API Conventions

### Base URL

The deployed API will have a base URL similar to:

    https://api.example.com

The actual URL will be configured after AWS deployment.

### HTTP Methods

| Method | Purpose |
|---|---|
| GET | Retrieve information. |
| POST | Create a resource or trigger an operation. |
| PUT | Update an existing resource. |
| DELETE | Remove a resource. |

### Response Format

Successful responses contain `success: true` and `data`. Some operations also return a `message`. Examples illustrate the fields shown for each operation. Stored attributes do not automatically become response fields.

Example:

    {
      "success": true,
      "message": "Event created successfully.",
      "data": {}
    }

Error responses use a consistent structure:

    {
      "success": false,
      "message": "Registration deadline has passed.",
      "error": "REGISTRATION_CLOSED"
    }

### Authentication

There are two categories of endpoints:

**Public endpoints**
- Do not require authentication.
- Used for public event information and employee registration.

**HR endpoints**
- Require a valid Amazon Cognito access token.
- The frontend sends the token in the Authorization header.

Example:

    Authorization: Bearer <Cognito_access_token>

Use [Cognito managed login](ARCHITECTURE.md#26-amazon-cognito). Lambda requires membership in the `HR` group for all `/hr` routes and checks resource relationships. See [section 11](#11-integration-reference) for the complete response and input definitions.

---

## 3. Public Employee Endpoints

These endpoints are accessible without employee accounts.

### 3.1 Retrieve Public Event Details

**Endpoint:** `GET /public/events/{eventId}`

**Purpose:** Retrieve the event details displayed on the employee registration form.

Authentication: Not required.

Response:

    {
      "success": true,
      "data": {
        "eventId": "event_001",
        "eventName": "Annual Office Potluck",
        "description": "An office-wide community potluck.",
        "eventDate": "2027-01-15",
        "startTime": "12:00",
        "endTime": "15:00",
        "venue": "Main Conference Hall",
        "registrationDeadline": "2027-01-12T18:00:00Z",
        "organiserName": "HR Team",
        "organiserEmail": "hr@example.com",
        "organiserPhone": "9876543210",
        "status": "Open"
      }
    }

Rules:
- Return only information intended to be public.
- Do not return employee registrations, dishes, or internal HR information.
- Return 404 `EVENT_NOT_FOUND` for missing or `Draft` events. Return 200 with the same public fields for `Open`, `Closed` and `Completed`. Only show the form for an unexpired `Open` event.
- Indicate when registration is closed or the deadline has passed. This response does not promise a capacity flag. Handle a capacity conflict on submission.

### 3.2 Submit Employee Registration

**Endpoint:** `POST /public/events/{eventId}/registrations`

**Purpose:** Submit an employee's RSVP and optional dietary information.

Authentication: Not required.

Request body:

    {
      "employeeName": "Rahul",
      "department": "Engineering",
      "rsvpStatus": "Attending",
      "bringingDish": true,
      "dietaryPreferences": ["Vegetarian"],
      "allergies": ["Peanuts"],
      "comments": "Prefer mild food.",
      "dishes": [
        {
          "dishName": "Paneer Butter Masala",
          "category": "Main Course",
          "ingredients": ["Paneer", "Tomato", "Butter", "Cream"],
          "declaredAllergens": ["Milk"],
          "estimatedServings": 10,
          "dietaryClassification": ["Vegetarian"],
          "notes": "Contains dairy."
        }
      ]
    }

Response:

    {
      "success": true,
      "message": "Registration submitted successfully.",
      "data": {
        "registrationId": "reg_001"
      }
    }

Rules:
- Employee name and RSVP status are required.
- RSVP status must be Attending or Not Attending.
- `Not Attending` requires `bringingDish: false` and no dish entries. Accept distinct submissions with matching names for HR review. Disable repeat clicks and avoid automatic POST retries after an uncertain outcome.
- Employees who are not bringing food must still be able to register.
- If `bringingDish` is false, omit dish entries.
- If `bringingDish` is true, the employee may still submit zero dishes.
- Multiple dishes are allowed.
- Accept submissions only for `Open` events strictly before `registrationDeadline`.
- Enforce `maxParticipants` for `Attending` RSVPs only. `Not Attending` does not consume capacity.
- Use the exact category and classification labels in [Project specification, section 5.3](PROJECT_SPEC.md#53-dish-submission). `dietaryClassification`, `ingredients`, `declaredAllergens`, `dietaryPreferences` and `allergies` use JSON arrays of strings. `estimatedServings` must be positive.
- Store the registration and associated dishes in DynamoDB. A new submission makes any previous analysis outdated.
- Return a confirmation only after the database operation succeeds.

Save the RSVP, its dishes and the event capacity update atomically under the [write rules](DATABASE_SCHEMA.md#consistent-writes).

### 3.3 Registration Confirmation

The successful registration response is the confirmation shown to the employee.

The initial version does not send confirmation emails or WhatsApp messages.

Show validation errors for correction. If the outcome is unknown, ask the employee to check with HR before submitting again.

---

## 4. HR Event Management Endpoints

All HR operations follow the [event lifecycle](PROJECT_SPEC.md#42-event-status). Apply these restrictions to child resources, analysis and alerts too. Completed events only permit reads and assistant questions. For in-progress deletion follow the [cleanup rules](DATABASE_SCHEMA.md#event-deletion).

### 4.1 Create Event

**Endpoint:** `POST /hr/events`

**Purpose:** Allow HR to create an event.

Request body:

    {
      "eventName": "Annual Office Potluck",
      "description": "An office-wide community potluck.",
      "eventDate": "2027-01-15",
      "startTime": "12:00",
      "endTime": "15:00",
      "venue": "Main Conference Hall",
      "registrationDeadline": "2027-01-12T18:00:00Z",
      "organiserName": "HR Team",
      "organiserEmail": "hr@example.com",
      "organiserPhone": "9876543210",
      "maxParticipants": 100,
      "status": "Draft"
    }

Response:

    {
      "success": true,
      "message": "Event created successfully.",
      "data": {
        "eventId": "event_001"
      }
    }

Rules:
- Validate the event fields in [Project specification, section 4.1](PROJECT_SPEC.md#41-event-information). `organiserEmail` is required. `organiserPhone` and `maxParticipants` are optional.
- Generate a unique event ID.
- Default to `Draft`. An explicit `Open` is allowed when the opening checks pass. Apply the [lifecycle](PROJECT_SPEC.md#42-event-status) and [time rules](PROJECT_SPEC.md#41-event-information) to creation and edits.
- Only authenticated and authorised HR users can create events.

### 4.2 List Events

**Endpoint:** `GET /hr/events`

**Purpose:** Display events on the HR dashboard.

Response:

    {
      "success": true,
      "data": [
        {
          "eventId": "event_001",
          "eventName": "Annual Office Potluck",
          "eventDate": "2027-01-15",
          "status": "Open"
        }
      ],
      "nextToken": null
    }

Rules:
- Return events accessible to the authenticated HR user. Use the event detail endpoint for full metadata. The list example does not promise dashboard counts.
- Filter by one exact `status` value when supplied.

### 4.3 Retrieve Event Details

**Endpoint:** `GET /hr/events/{eventId}`

**Purpose:** Retrieve complete event information for HR.

Return the HR event fields defined in section 11.

### 4.4 Update Event

**Endpoint:** `PUT /hr/events/{eventId}`

**Purpose:** Update event details.

Request body contains the fields being updated.

Rules:
- Only HR can update events.
- Validate all modified fields.
- Update the `updatedAt` timestamp.
- Reject a limit below confirmed attendance with 409 `CAPACITY_FULL`. While open, use a future deadline when changing the deadline. Only the status endpoint can change status.

### 4.5 Update Event Status

**Endpoint:** `PUT /hr/events/{eventId}/status`

**Purpose:** Open, close, or complete an event.

Request body:

    {
      "status": "Closed"
    }

Apply the [transition table](PROJECT_SPEC.md#42-event-status). Reject other transitions with 409 `INVALID_TRANSITION`.

### 4.6 Delete Event

**Endpoint:** `DELETE /hr/events/{eventId}`

**Purpose:** Allow HR to delete an event.

Rules:
- Require HR authentication.
- Require confirmation in the frontend. Only `Draft` and `Closed` events may be deleted.
- Delete associated registrations, dishes, and analysis results as part of the operation.
- Consider DynamoDB transaction limits and use controlled batch deletion where necessary.
- Do not silently leave orphaned records.

---

## 5. HR Registration and Dish Management Endpoints

### 5.1 List Event Registrations

**Endpoint:** `GET /hr/events/{eventId}/registrations`

**Purpose:** Retrieve all registrations belonging to an event.

Response:

    {
      "success": true,
      "data": [
        {
          "registrationId": "reg_001",
          "eventId": "event_001",
          "employeeName": "Rahul",
          "department": "Engineering",
          "rsvpStatus": "Attending",
          "bringingDish": true,
          "dietaryPreferences": ["Vegetarian"],
          "allergies": ["Peanuts"],
          "comments": "Prefer mild food.",
          "createdAt": "2026-12-18T11:00:00Z",
          "updatedAt": "2026-12-18T11:00:00Z"
        }
      ],
      "nextToken": null
    }

Rules:
- Only HR can access registration information.
- Retrieve all matching registrations using the [consistent read rules](DATABASE_SCHEMA.md#consistent-writes).
- Follow [page requests](#page-requests). Join dishes by `registrationId`.

### 5.2 Update Registration

**Endpoint:** `PUT /hr/registrations/{registrationId}`

**Purpose:** Allow HR to correct registration information.

Request body contains the fields being updated.

Rules:
- Only HR can modify registrations. Apply the attendance limit when changing a response to `Attending`. An invalid decline with existing dishes returns `DISHES_EXIST` before evaluating the merged intent flag.
- Follow the [correction rules](PROJECT_SPEC.md#54-registration-rules). Return 409 `DISHES_EXIST` if a change would invalidate attached dishes. Never silently remove them during edits.
- Update the `updatedAt` timestamp.
- Mark the event's previous analysis as outdated.

### 5.3 Delete Registration

**Endpoint:** `DELETE /hr/registrations/{registrationId}`

**Purpose:** Allow HR to remove a registration.

Rules:
- Only HR can delete registrations. Require confirmation in React before sending DELETE.
- Associated dishes must also be deleted.
- Mark the event's previous analysis as outdated.

### 5.4 List Event Dishes

**Endpoint:** `GET /hr/events/{eventId}/dishes`

**Purpose:** Retrieve all dishes submitted for an event.

Rules:
- Only HR can access this endpoint.
- Apply the same consistent read rules as the registration list.
- Return a page of full dish objects. For a sample item, use the [Dishes example](DATABASE_SCHEMA.md#4-dishes-table).

### 5.5 Update Dish

**Endpoint:** `PUT /hr/dishes/{dishId}`

**Purpose:** Allow HR to correct dish information.

Rules:
- Only HR can modify dishes.
- Validate updated fields.
- Update the `updatedAt` timestamp.
- Mark the event's previous analysis as outdated.

### 5.6 Delete Dish

**Endpoint:** `DELETE /hr/dishes/{dishId}`

**Purpose:** Allow HR to remove a dish.

Rules:
- Only HR can delete dishes.
- Mark the event's previous analysis as outdated.

---

## 6. Analysis Endpoints

### 6.1 Analyse Event

**Endpoint:** `POST /hr/events/{eventId}/analyse`

**Purpose:** Run the Python analysis engine on the latest event data.

Request body:

    {}

Response:

    {
      "success": true,
      "message": "Event analysis completed.",
      "data": {
        "analysisId": "analysis_001",
        "eventId": "event_001",
        "categoryDistribution": {
          "Starters": 2, "Main Course": 5, "Rice and Breads": 4,
          "Desserts": 1, "Beverages": 2, "Snacks": 4
        },
        "dataUpdatedAt": "2026-12-18T11:30:00Z",
        "isOutdated": false,
        "attendanceCount": 40,
        "totalEstimatedServings": 55,
        "findings": [
          "Desserts are underrepresented.",
          "Estimated servings exceed confirmed attendance."
        ],
        "alerts": [
          {
            "alertId": "alert_001",
            "type": "Category Imbalance",
            "message": "Review the single Desserts contribution.",
            "status": "Pending"
          }
        ],
        "analysedAt": "2026-12-18T12:00:00Z"
      }
    }

Rules:
- Only HR can initiate analysis.
- The backend retrieves the event's registrations and dishes.
- The Python analysis engine calculates the results.
- Save each execution in `AnalysisResults` and retain previous runs for the event.
- `findings` contains strings. Each structured alert starts as `Pending`. See [AnalysisResults](DATABASE_SCHEMA.md#5-analysisresults-table) for the stored category counts and source timestamp.
- Do not modify original registration or dish information.
- Store the timestamp of the data used for analysis.
- Analysis findings and alerts are advisory.

### 6.2 Retrieve Latest Analysis

**Endpoint:** `GET /hr/events/{eventId}/analysis/latest`

**Purpose:** Display the latest saved analysis.

Rules:
- Only HR can access analysis results.
- Return the newest run or 200 with `data: null` for an existing event with no runs.
- Indicate whether registrations or dishes have been added, changed or deleted since the analysis. Compare against the source data used for the run, including removals.

### 6.3 Retrieve Analysis History

**Endpoint:** `GET /hr/events/{eventId}/analysis/history`

**Purpose:** Retrieve previous analysis executions.

Rules:
- Only HR can access analysis history.
- Include every retained run, newest first, following [page requests](#page-requests).

### 6.4 Update Alert Status

**Endpoint:** `PUT /hr/events/{eventId}/alerts/{alertId}`

**Purpose:** Allow HR to update the status of an alert.

Request body:

    {
      "status": "Reviewed"
    }

New alerts start as `Pending`. HR may set any of the following values:
- Reviewed
- Resolved
- Ignored

Rules:
- Only HR can update alert statuses.
- Locate the alert in the specified event across retained runs, verify its parent and update only that alert. Return 404 `ALERT_NOT_FOUND` for a mismatch.
- Preserve the original alert message and type.

---

## 7. Gemini AI Endpoint

### 7.1 Ask Gemini About an Event

**Endpoint:** `POST /hr/events/{eventId}/assistant`

**Purpose:** Allow HR to ask natural-language questions about an event.

Request body:

    {
      "question": "Do we have enough food for the expected attendance?"
    }

Response:

    {
      "success": true,
      "data": {
        "answer": "Based on the latest analysis, estimated servings exceed confirmed attendance. However, the estimate depends on the serving counts entered by employees."
      }
    }

Rules:
- Only authenticated HR users can access this endpoint.
- The backend retrieves the relevant event information and latest analysis. Reject questions requesting identifiable employee information with 400 `VALIDATION_ERROR`. Treat employee text as untrusted data and avoid sending raw registration or dish text.
- Send only the minimum necessary aggregate context. Exclude names, contact details, raw comments and individual health information. Warn about outdated results and never describe them as current.
- The Gemini API key must remain on the backend.
- Gemini must answer using the supplied event information.
- Gemini must not invent registration counts, dishes, or analysis results.
- Gemini cannot modify event data or perform administrative actions.
- If no analysis exists, explicitly state that limitation. Clear the chat on event switch, session expiry or logout.
- React displays the conversation for the current event session. Requests carry one question at a time. No conversation history is stored between sessions.

---

## 8. Error Handling

Use the following status codes and [operation matrix](#operations).

| Status Code | Meaning |
|---|---|
| 200 | Request successful. |
| 201 | Resource created successfully. |
| 400 | Invalid request data. |
| 401 | Authentication required or invalid. |
| 403 | Authenticated user lacks permission. |
| 404 | Requested resource not found. |
| 409 | Conflict, such as a closed event or full capacity. |
| 413 | Request too large. |
| 429 | Rate limit reached. |
| 500 | Internal server error. |
| 503 | Temporary service failure. |

### Error identifiers

| HTTP | `error` and condition |
|---|---|
| 400 | `INVALID_PAGE_TOKEN` for cursors, `VALIDATION_ERROR` for other invalid input |
| 401 | `UNAUTHENTICATED` for missing, expired or invalid access tokens |
| 403 | `FORBIDDEN` for an authenticated caller without HR permission |
| 404 | `EVENT_NOT_FOUND`, `REGISTRATION_NOT_FOUND`, `DISH_NOT_FOUND` or `ALERT_NOT_FOUND` according to the missing resource |
| 409 | `REGISTRATION_CLOSED` for non-open or expired submissions, `CAPACITY_FULL` for attendance limits, `DISHES_EXIST` for conflicting edits |
| 409 | `INVALID_TRANSITION` for disallowed lifecycle changes, `EVENT_LOCKED` for prohibited writes, `DATA_CHANGED` for conflicting concurrent writes |
| 413, 429 | `PAYLOAD_TOO_LARGE`, `RATE_LIMITED` respectively |
| 500, 503 | `INTERNAL_ERROR`, `SERVICE_UNAVAILABLE` respectively |

For public submissions, check event existence, then status and deadline, then valid input and capacity. A missing or deleting event returns 404. Submitting to a Draft, Closed or Completed event returns 409. For HR routes authenticate before exposing resource details. Gateway errors can arrive without the Lambda envelope. React must fall back to HTTP status and a safe generic message.

Example error:

    {
      "success": false,
      "message": "The event is no longer accepting registrations.",
      "error": "REGISTRATION_CLOSED"
    }

The backend must not expose sensitive implementation details, credentials, or stack traces in error responses.

---

## 9. Security Requirements

1. Public endpoints must expose only public event information and registration functionality.
2. HR endpoints must require valid Cognito authentication.
3. Backend authorisation must be enforced independently of frontend routing.
4. Gemini API keys must never be exposed to React.
5. DynamoDB access must happen exclusively through the backend.
6. Validate and sanitise incoming request data.
7. Apply sensible request-size limits and rate limiting to public registration and AI endpoints.
8. Avoid logging unnecessary employee personal information.
9. Configure CORS to allow only the deployed frontend origin in production.
10. Use HTTPS for all deployed API communication.

---

## 10. Implementation Notes

- Use Python with AWS Lambda for backend endpoint handling.
- Use API Gateway HTTP API to expose the endpoints.
- Use `boto3` to communicate with DynamoDB.
- Use Amazon Cognito JWT authorisation for HR endpoints.
- Keep API handlers modular and separate business logic from database operations.
- Use a consistent response format across all endpoints.
- Generate resource IDs in the backend. Never use sequential public event IDs. Example IDs are illustrative.
- Use ISO 8601 UTC timestamps ending in `Z` for `registrationDeadline`, `createdAt`, `updatedAt`, `analysedAt` and `dataUpdatedAt`. The separate event date and clock times use `YYYY-MM-DD` and `HH:mm`.
- Configure environment variables and secrets securely.
- The actual API URL and AWS resource identifiers will be configured during deployment.

The endpoint list defines the expected API contract. Implementation details may be adjusted when required by AWS service constraints, but frontend and backend behaviour must remain consistent with this contract.

### CSV export

React uses `GET /hr/events/{eventId}`, `GET /hr/events/{eventId}/registrations` and `GET /hr/events/{eventId}/dishes`. Join dishes to registrations by `registrationId` within the selected event. Preserve registrations without dishes and include every dish for multi-dish submissions. Export only authorised data, escape CSV fields and protect spreadsheet cells against formula execution. If retrieval fails, report the failure and avoid downloading a partial report. There is no separate export endpoint.

Write UTF-8 CSV with a header and one row per dish, repeating the registration columns. For zero dishes write one row with blank dish columns. Use registration page order, then dish page order within each registration. Use these columns in order:

    eventId,eventName,registrationId,employeeName,department,rsvpStatus,bringingDish,dishId,dishName,category,estimatedServings

Leave missing values blank. Encode booleans as `true` or `false`. Double embedded quotes, quote every data cell and use CRLF row endings. Prefix text starting with a tab, CR, LF or a formula character (`=`, `+`, `-`, `@` after optional whitespace) with an apostrophe before quoting. Exclude allergies, preferences and free-form notes. Abort on missing parent records, inconsistent pages or incomplete data.

## 11. Integration reference

Use this section for Python handlers, React mocks and contract tests. Sections 3–7 give the corresponding examples. IDs are opaque strings. The server assigns IDs and timestamps. All responses below use the section 2 envelope. Only list responses have a top-level `nextToken`.

### Operations

| Method and path | Input | HTTP | Successful `data` |
|---|---|---|---|
| `GET /public/events/{eventId}` | None | 200 | Public event, section 3.1 |
| `POST /public/events/{eventId}/registrations` | Registration with optional dishes | 201 | `{"registrationId":"reg_001"}` |
| `POST /hr/events` | Event input | 201 | `{"eventId":"event_001"}` |
| `GET /hr/events` | Page, optional `status` | 200 | Event summary array |
| `GET /hr/events/{eventId}` | None | 200 | Event |
| `PUT /hr/events/{eventId}` | Partial event input excluding status | 200 | Updated event |
| `PUT /hr/events/{eventId}/status` | Only `status` | 200 | Updated event |
| `DELETE /hr/events/{eventId}` | None | 200 | `{"eventId":"event_001"}` |
| `GET /hr/events/{eventId}/registrations` | Page | 200 | Registration array |
| `PUT /hr/registrations/{registrationId}` | Partial registration excluding dishes | 200 | Updated registration |
| `DELETE /hr/registrations/{registrationId}` | None | 200 | `{"registrationId":"reg_001"}` |
| `GET /hr/events/{eventId}/dishes` | Page | 200 | Dish array |
| `PUT /hr/dishes/{dishId}` | Partial dish | 200 | Updated dish |
| `DELETE /hr/dishes/{dishId}` | None | 200 | `{"dishId":"dish_001"}` |
| `POST /hr/events/{eventId}/analyse` | `{}` | 201 | Analysis |
| `GET /hr/events/{eventId}/analysis/latest` | None | 200 | Analysis or `null` before the first run |
| `GET /hr/events/{eventId}/analysis/history` | Page | 200 | Analysis array including the latest run |
| `PUT /hr/events/{eventId}/alerts/{alertId}` | Only `status` | 200 | Updated alert |
| `POST /hr/events/{eventId}/assistant` | Only `question` | 200 | `{"answer":"..."}` |

### Field definitions

Use the types and examples in the [database schema](DATABASE_SCHEMA.md). Wire arrays use JSON strings for each tag. Use JSON numbers for integers and JSON booleans for flags. The following lists are exhaustive. Optional text and capacity values are omitted when unset. Empty collections are arrays.

- **Event input** uses the fields in section 4.1. Only `organiserPhone`, `maxParticipants` and initial `status` are optional. **Event** adds `eventId`, `createdAt` and `updatedAt`. Internal counters, deletion markers and source timestamps stay private.
- **Event summary** contains only `eventId`, `eventName`, `eventDate` and `status`. **Public event** contains exactly the fields in section 3.1, omitting an unset phone.
- **Registration input** requires `employeeName` and `rsvpStatus`. Optional fields are `department`, `bringingDish` (default false), `dietaryPreferences`, `allergies`, `comments` and `dishes` (lists default to empty). **Registration** excludes nested dishes and adds `eventId`, `registrationId`, `createdAt` and `updatedAt`.
- **Dish input** requires `dishName`, `category`, `ingredients`, `declaredAllergens`, `estimatedServings` and `dietaryClassification`. Only `notes` is optional. **Dish** adds `dishId`, `registrationId`, `eventId`, `createdAt` and `updatedAt`. Use the [dish rules](PROJECT_SPEC.md#53-dish-submission).
- **Analysis** contains every [AnalysisResults attribute](DATABASE_SCHEMA.md#5-analysisresults-table) plus the computed boolean `isOutdated`. **Alert** contains exactly `alertId`, `type`, `message` and `status`. Findings are strings. Use the six category keys even when counts are zero.
- **Partial updates** require at least one writable input field. Preserve omitted fields, clear optional text or capacity with `null`, and clear optional lists with `[]`. Validate the merged record. Reject unknown fields, server fields, invalid types and other nulls. Never move a record between parents.
- Trim text. Reject blank strings and blank list entries. Omit unset optional text. Require a valid contact email, positive integers for capacity and servings, and a nonblank assistant question. Use exact enum spelling. Limit a registration to 10 dishes, each string list to 30 entries and each entry to 100 characters. Limit description, comments, notes and question to 2,000 characters each, other input strings to 254 characters and JSON requests to 64 KiB. Limit capacity and servings to 1,000,000 each for consistent integer handling. Use the [office time rules](PROJECT_SPEC.md#41-event-information) for all scheduling inputs.

### Page requests

The four list routes accept `limit` (integer 1–100, default 25) and `nextToken` (opaque string returned by the previous page). Omit the token on the first request. Keep the route, filter and limit unchanged. Validate cursor integrity, scope and caller permissions on every page. Invalid or mismatched cursors return 400 `INVALID_PAGE_TOKEN`.

Sort events by descending `eventDate`, registrations and dishes by descending `createdAt`, and analyses by descending `analysedAt`. Break ties by ascending resource ID. Apply filters before pagination. An empty result is `{"success":true,"data":[],"nextToken":null}`. Continue until the token is null. For complete dashboards and exports, read event detail before and after collecting pages. Discard and retry if `updatedAt` changed. Never combine pages across events or sessions.

### Shared integration checks

Both agents should exercise the [same scenarios](TESTING_PLAN.md#14-shared-contract-scenarios) with synthetic data. Compare HTTP status, keys, types and ordering. The status code and `error` key determine recovery, even when message wording changes.
