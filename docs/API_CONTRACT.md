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

The backend must verify the authenticated user's permissions before allowing HR operations.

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
- Reject registration access if the event does not exist.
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
- Bringing a dish is optional.
- Employees who are not bringing food must still be able to register.
- If `bringingDish` is false, omit dish entries.
- If `bringingDish` is true, the employee may still submit zero dishes.
- Multiple dishes are allowed.
- Accept submissions only for `Open` events strictly before `registrationDeadline`.
- Enforce `maxParticipants` for `Attending` RSVPs only. `Not Attending` does not consume capacity.
- Use the exact category and classification labels in [Project specification, section 5.3](PROJECT_SPEC.md#53-dish-submission). `dietaryClassification`, `ingredients`, `declaredAllergens`, `dietaryPreferences` and `allergies` use JSON arrays of strings. `estimatedServings` must be positive.
- Store the registration and associated dishes in DynamoDB. A new submission makes any previous analysis outdated.
- Return a confirmation only after the database operation succeeds.

The backend should use an appropriate DynamoDB transaction when saving a registration and its associated dishes together.

### 3.3 Registration Confirmation

The successful registration response is the confirmation shown to the employee.

The initial version does not send confirmation emails or WhatsApp messages.

If submission fails, the frontend must display a useful error and allow the employee to try again.

---

## 4. HR Event Management Endpoints

All endpoints in this section require Cognito authentication.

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
- New events should default to Draft unless HR explicitly chooses another valid status.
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
      ]
    }

Rules:
- Return events accessible to the authenticated HR user. Use the event detail endpoint for full metadata. The list example does not promise dashboard counts.
- Support filtering by status if required.

### 4.3 Retrieve Event Details

**Endpoint:** `GET /hr/events/{eventId}`

**Purpose:** Retrieve complete event information for HR.

Response includes the event details stored in the Events table.

### 4.4 Update Event

**Endpoint:** `PUT /hr/events/{eventId}`

**Purpose:** Update event details.

Request body contains the fields being updated.

Rules:
- Only HR can update events.
- Validate all modified fields.
- Update the `updatedAt` timestamp.
- Changes that affect registration availability must be checked by the backend.

### 4.5 Update Event Status

**Endpoint:** `PUT /hr/events/{eventId}/status`

**Purpose:** Open, close, or complete an event.

Request body:

    {
      "status": "Closed"
    }

Allowed statuses:
- Draft
- Open
- Closed
- Completed

The backend must reject invalid status transitions where appropriate.

### 4.6 Delete Event

**Endpoint:** `DELETE /hr/events/{eventId}`

**Purpose:** Allow HR to delete an event.

Rules:
- Require HR authentication.
- Require confirmation in the frontend.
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
          "employeeName": "Rahul",
          "department": "Engineering",
          "rsvpStatus": "Attending",
          "bringingDish": true,
          "dietaryPreferences": ["Vegetarian"],
          "allergies": ["Peanuts"]
        }
      ]
    }

Rules:
- Only HR can access registration information.
- Retrieve registrations using the event ID index.
- Support pagination if the number of registrations becomes large. Agree on the pagination format before implementing it. Never treat a partial result as the full event.

### 5.2 Update Registration

**Endpoint:** `PUT /hr/registrations/{registrationId}`

**Purpose:** Allow HR to correct registration information.

Request body contains the fields being updated.

Rules:
- Only HR can modify registrations. Apply the attendance limit when changing a response to `Attending`.
- Validate updated values.
- Update the `updatedAt` timestamp.
- Mark the event's previous analysis as outdated.

### 5.3 Delete Registration

**Endpoint:** `DELETE /hr/registrations/{registrationId}`

**Purpose:** Allow HR to remove a registration.

Rules:
- Only HR can delete registrations.
- Associated dishes must also be deleted.
- Mark the event's previous analysis as outdated.

### 5.4 List Event Dishes

**Endpoint:** `GET /hr/events/{eventId}/dishes`

**Purpose:** Retrieve all dishes submitted for an event.

Rules:
- Only HR can access this endpoint.
- Retrieve dishes using the event ID index.
- Return the associated registration ID for each dish.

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
        "attendanceCount": 40,
        "totalEstimatedServings": 55,
        "findings": [
          "Dessert options are relatively limited.",
          "Estimated servings exceed confirmed attendance."
        ],
        "alerts": [
          {
            "alertId": "alert_001",
            "type": "Category Imbalance",
            "message": "Dessert options may be insufficient.",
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
- Return the latest analysis for the event.
- Indicate whether registrations or dishes have been added, changed or deleted since the analysis. Compare against the source data used for the run, including removals.

### 6.3 Retrieve Analysis History

**Endpoint:** `GET /hr/events/{eventId}/analysis/history`

**Purpose:** Retrieve previous analysis executions.

Rules:
- Only HR can access analysis history.
- Return analysis results ordered by analysis timestamp.

### 6.4 Update Alert Status

**Endpoint:** `PUT /hr/events/{eventId}/alerts/{alertId}`

**Purpose:** Allow HR to update the status of an alert.

Request body:

    {
      "status": "Reviewed"
    }

Allowed statuses:
- Pending
- Reviewed
- Resolved
- Ignored

Rules:
- Only HR can update alert statuses.
- Validate the requested status.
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
- The backend retrieves the relevant event information and latest analysis.
- The backend sends relevant context to the Gemini API.
- The Gemini API key must remain on the backend.
- Gemini must answer using the supplied event information.
- Gemini must not invent registration counts, dishes, or analysis results.
- Gemini cannot modify event data or perform administrative actions.
- If analysis has not been performed, Gemini should clearly communicate that limitation.
- React displays the conversation for the current event session. Requests carry one question at a time. No conversation history is stored between sessions.

---

## 8. Error Handling

The backend should use appropriate HTTP status codes.

| Status Code | Meaning |
|---|---|
| 200 | Request successful. |
| 201 | Resource created successfully. |
| 400 | Invalid request data. |
| 401 | Authentication required or invalid. |
| 403 | Authenticated user lacks permission. |
| 404 | Requested resource not found. |
| 409 | Conflict, such as a closed event or full capacity. |
| 500 | Internal server error. |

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
- Generate resource IDs in the backend.
- Use ISO 8601 UTC timestamps ending in `Z` for `registrationDeadline`, `createdAt`, `updatedAt`, `analysedAt` and `dataUpdatedAt`. The separate event date and clock times use `YYYY-MM-DD` and `HH:mm`.
- Configure environment variables and secrets securely.
- The actual API URL and AWS resource identifiers will be configured during deployment.

The endpoint list defines the expected API contract. Implementation details may be adjusted when required by AWS service constraints, but frontend and backend behaviour must remain consistent with this contract.

### CSV export

React uses `GET /hr/events/{eventId}`, `GET /hr/events/{eventId}/registrations` and `GET /hr/events/{eventId}/dishes`. Join dishes to registrations by `registrationId` within the selected event. Preserve registrations without dishes and include every dish for multi-dish submissions. Export only authorised data, escape CSV fields and protect spreadsheet cells against formula execution. If retrieval fails, report the failure and avoid downloading a partial report. There is no separate export endpoint.

## 11. Open decisions for the project owner

The following details need agreement before implementing the affected features. Until then, keep unconfirmed fields out of shared mocks and avoid relying on unspecified behaviour.

| Area | Decision needed |
|---|---|
| Events | Define allowed transitions, reopening, completed-event edits and deletion eligibility. Specify public responses for each non-open state. The backend must check capacity on submission. |
| HTTP responses | Confirm success status codes and payloads for operations without examples, and agree on error identifiers for the UI. |
| Access | Choose the Cognito sign-in interface and how HR users receive event permissions. The API already requires a Cognito access token and event-level authorisation. |
| Registrations | Define duplicate handling, whether a declining employee can contribute food, and how HR handles existing dishes when changing an RSVP or contribution intent. There is no separate operation to add a dish after registration. |
| Dietary inputs | Decide which labels can be combined and whether preferences and allergens use controlled options or free text. |
| Dashboard and CSV | Confirm list fields for recent activity and exports, including comments and timestamps, the dish response fields, and pagination for complete results. Define CSV columns and row layout. |
| Analysis | Specify which stored fields each response exposes, how to represent no previous run and outdated results, and how to detect changes including deletions. Define history ordering direction and how to locate an alert within retained runs. |
| Time | Agree on a time zone for displaying event clock times and converting deadline inputs to UTC. |
