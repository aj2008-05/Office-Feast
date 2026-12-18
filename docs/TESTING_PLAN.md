# Office Feast — Testing Plan

## 1. Overview

This document defines the testing strategy for Office Feast.

Testing will ensure that:
- Employees can successfully register for events.
- HR can manage events, registrations, and dishes.
- Data is correctly stored and retrieved from DynamoDB.
- The Python analysis engine produces accurate results.
- Gemini answers questions using actual event information.
- Authentication and access restrictions work correctly.
- The application handles invalid inputs and errors safely.

Testing will be performed throughout development rather than only after the application is completed.

---

## 2. Testing Categories

The project will use five main categories of testing.

| Testing Type | Purpose |
|---|---|
| Unit Testing | Test individual Python functions and React components. |
| Integration Testing | Verify communication between frontend, backend, and AWS services. |
| API Testing | Verify that API endpoints return the expected responses. |
| Functional Testing | Test complete employee and HR workflows. |
| Security Testing | Verify authentication, authorisation, and data protection. |

---

## 3. Backend Unit Testing

**Technology:** Python `pytest`

Individual backend functions will be tested independently.

### Event Management

Test cases:
- Creating an event with valid information.
- Rejecting an event with missing required fields.
- Rejecting invalid event dates or times.
- Generating unique event IDs.
- Updating event information.
- Rejecting invalid event statuses.
- Defaulting to `Draft` when no status is provided.

### Employee Registration

Test cases:
- Accepting a valid attending registration.
- Accepting a `Not Attending` registration.
- Accepting a registration without a dish.
- Accepting multiple dishes in one registration.
- Rejecting missing employee names.
- Rejecting invalid RSVP statuses.
- Rejecting submissions for `Draft`, `Closed` and `Completed` events.
- Accepting an otherwise valid RSVP just before the UTC deadline and rejecting it at or after the deadline.
- Rejecting additional `Attending` responses at capacity while accepting valid `Not Attending` responses.
- Accepting zero dishes with `bringingDish` set to true and rejecting dish entries with it set to false.

### Dish Management

Test cases:
- Saving a valid dish.
- Accepting multiple dishes for one registration.
- Rejecting invalid serving counts.
- Checking that even one `dietaryClassification` label uses an array.
- Rejecting missing required dish information.
- Updating dish information.
- Deleting a dish.

### Analysis Engine

Test cases:
- Correctly calculating the number of attending employees.
- Correctly calculating total estimated servings.
- Counting dishes using all six [category labels](PROJECT_SPEC.md#53-dish-submission) and detecting missing categories.
- Identifying underrepresented food categories.
- Identifying potentially similar dish names.
- Identifying possible dietary conflicts using declared information.
- Identifying possible allergen conflicts using declared information.
- Handling events with no registrations.
- Handling events with no submitted dishes.
- Handling registrations where nobody is bringing food.

The analysis engine must not treat an employee who is not bringing food as an incomplete registration.

---

## 4. Frontend Testing

The React frontend will be tested to verify that the interface behaves correctly.

### Employee Registration Form

Test cases:
- Displaying the correct event information.
- Displaying the HR contact details.
- Allowing employees to enter their names.
- Allowing employees to select their RSVP status.
- Allowing employees to choose whether they are bringing food.
- Showing dish fields only when appropriate.
- Allowing multiple dishes to be entered.
- Displaying validation errors.
- Displaying successful registration confirmation.
- Displaying useful error messages when submission fails.
- Working correctly on mobile screens.

### HR Dashboard

Test cases:
- Opening Cognito managed login, verifying the callback and clearing session data on logout or expiry.
- Allowing authenticated HR users to access the dashboard.
- Displaying events and their statuses.
- Creating new events.
- Editing and closing events.
- Displaying registrations and submitted dishes.
- Updating or removing registrations and dishes.
- Displaying analysis results.
- Displaying outdated analysis warnings.
- Allowing HR to update alert statuses.
- Exporting complete authorised data in React, including registrations with zero or multiple dishes. Verify CSV quoting and spreadsheet formula protection.
- Allowing HR to ask Gemini questions about an event.

---

## 5. API Testing

API endpoints will be tested to verify that requests and responses follow `API_CONTRACT.md`.

### Public API

| Test | Expected Result |
|---|---|
| Retrieve an existing public event | Event details returned. |
| Retrieve a nonexistent event | 404 error. |
| Submit a valid registration | Registration saved successfully. |
| Submit an invalid registration | 400 error. |
| Register for a closed event | 409 conflict. |
| Register at or after the deadline | Registration rejected. |
| Submit `Attending` at capacity | 409 conflict. |
| Submit `Not Attending` at capacity while open before the deadline | Registration accepted. |
| Access HR registration data without authentication | 401 error. |

### HR API

| Test | Expected Result |
|---|---|
| Create an event with valid authentication | Event created. |
| Create an event without authentication | 401 error. |
| Access an event without the required HR permission using a valid access token | 403 error. |
| Delete a Draft or Closed event after HR confirmation | Associated registrations, dishes and analysis history are removed. |
| Delete a registration | Its dishes are removed. |
| Retrieve event registrations | Correct registrations returned. |
| Update a registration | Changes saved. |
| Delete a dish | Dish removed. |
| Run event analysis | Analysis result generated and saved. |
| Retrieve latest analysis | Latest result returned. |
| Update a `Pending` alert to `Reviewed`, `Resolved` or `Ignored` | Original message, type and source data are preserved. |
| Ask Gemini a question | Answer returned using event context. |

---

## 6. AWS Integration Testing

Use mocks for local testing. Obtain explicit owner approval before creating, changing or deploying real AWS resources for integration tests.

### Amazon API Gateway and AWS Lambda

Verify:
- API Gateway successfully invokes the Python Lambda function.
- Correct HTTP methods and paths are configured.
- Requests reach the correct backend handlers.
- Responses are returned in the expected JSON format.
- Backend errors are handled correctly.

### Amazon DynamoDB

Verify:
- Events are saved and retrieved correctly.
- Registrations are associated with the correct events.
- Dishes are associated with the correct registrations.
- Analysis results are stored successfully.
- Global Secondary Indexes return the correct records.
- Registration and dish creation behave correctly when database operations fail.

### Amazon Cognito

Verify:
- HR users can log in.
- Valid access tokens for the correct client with `HR` membership are accepted. Reject ID tokens, invalid callback state and non-HR access.
- Invalid or expired tokens are rejected.
- Unauthenticated users cannot access HR endpoints.
- Public employee registration remains accessible without authentication.

### AWS Amplify Hosting

Verify:
- The React application deploys successfully.
- The deployed frontend can communicate with API Gateway.
- The application works after refreshing a page.
- Public registration links work when opened directly.
- Production environment configuration is correct.

---

## 7. Gemini Integration Testing

Gemini will be tested separately from the Python analysis engine.

Test cases:
- Asking questions about event attendance.
- Asking questions about food category distribution.
- Asking whether estimated servings are sufficient.
- Asking about declared dietary and allergen conflicts.
- Asking questions when no analysis has been performed.
- Handling questions for events with incomplete information.
- Clearing displayed conversation history when the event session ends.
- Handling Gemini API errors or unavailable service.
- Ensuring Gemini does not invent event information.
- Ensuring Gemini cannot modify event data.

Python calculations must remain the source of truth for numerical analysis.

Gemini is responsible for explaining available information, not independently calculating or inventing results.

---

## 8. Security Testing

The following security checks must be performed:

1. Verify that HR endpoints reject unauthenticated requests.
2. Verify that public endpoints cannot retrieve private employee information.
3. Verify that employees cannot access other employees' registration records.
4. Verify that React does not contain AWS secret credentials or Gemini API keys.
5. Verify that Gemini API keys are stored securely on the backend.
6. Verify that changing an ID cannot grant access to records outside an HR user's authorised events.
7. Verify that invalid request data is rejected.
8. Verify that sensitive employee information is not unnecessarily written to logs.
9. Verify that production API communication uses HTTPS.
10. Verify that public endpoints have sensible rate limits.

---

## 9. End-to-End Functional Testing

The following complete workflows must be tested.

### Workflow A: HR Creates an Event

1. HR opens the application.
2. HR logs in.
3. HR creates an event.
4. The backend validates the event.
5. The event is saved in DynamoDB.
6. The event appears on the HR dashboard.
7. HR opens registration and obtains the event-specific public registration link.

Expected result: The event is successfully created and available for employee registration when its status is Open.

### Workflow B: Employee Registers

1. HR shares the registration link.
2. An employee opens the link.
3. The application retrieves public event details.
4. The employee enters their information.
5. The employee selects an RSVP status.
6. The employee optionally submits one or more dishes.
7. The frontend sends the registration request.
8. The backend validates the information.
9. The registration and dishes are saved in DynamoDB.
10. The employee receives an on-screen confirmation.

Expected result: The registration appears on the HR dashboard with the correct information.

### Workflow C: HR Analyses an Event

1. HR opens an event.
2. HR views registrations and dishes.
3. HR selects Analyse Event.
4. The backend retrieves event data.
5. The Python analysis engine processes the data.
6. Analysis results are saved in DynamoDB.
7. The HR dashboard displays findings and alerts.
8. HR reviews the results.

Expected result: The dashboard displays the latest analysis correctly.

### Workflow D: HR Uses Gemini

1. HR opens the event assistant.
2. HR enters a question.
3. The frontend sends the question to the backend.
4. The backend retrieves relevant event information and analysis results.
5. The backend sends the context to Gemini.
6. Gemini generates an answer.
7. The backend returns the answer.
8. The frontend displays the response.

Expected result: Gemini provides an answer grounded in the event's actual data.

### Workflow E: HR Updates Event Data

1. Submit a new registration with optional dishes, or have HR edit or delete existing contributions.
2. The backend saves the change.
3. The event's previous analysis is marked outdated.
4. The dashboard displays an outdated analysis warning.
5. HR runs Analyse Event again.
6. The new run becomes the default and the earlier run remains available in the event history.

Expected result: The dashboard clearly distinguishes current analysis from outdated analysis.

---

## 10. Test Data

Development and testing will use sample event data.

Example test scenarios:

| Scenario | Expected Behaviour |
|---|---|
| Event with 20 attendees and 20 estimated servings | Analysis reports a matching estimate without guaranteeing adequacy. |
| Event with fewer estimated servings than attendees | Analysis flags possible food shortage. |
| Event with no `Desserts` submissions | Analysis identifies the missing category. |
| Event with several similar dish names | Analysis flags possible duplicates for HR review. |
| Employee declares `Peanuts` and a dish declares `peanuts` | Analysis flags a potential conflict. |
| Event with no registrations | Analysis handles empty data correctly. |
| Event with no food contributions | Analysis handles zero dishes correctly. |
| Event with no maximum participant limit | Registration is not rejected due to capacity. |

Allergy and dietary findings are based only on information declared by employees and dish submitters. The application must not claim to guarantee food safety.

---

## 11. Testing Tools

| Tool | Purpose |
|---|---|
| `pytest` | Python backend unit tests. |
| `unittest.mock` | Mocking AWS and external API dependencies. |
| Postman | Manual API testing. |
| Browser Developer Tools | Frontend debugging and network inspection. |
| React Testing Library | React component testing where useful. |
| AWS CloudWatch | Lambda logs and error monitoring. |
| GitHub | Version control and review of changes. |

Automated testing should focus first on backend validation, registration workflows, and the Python analysis engine.

---

## 12. Testing Completion Criteria

The application will be considered ready for demonstration when:

- HR can log in successfully.
- HR can create and manage events.
- Employees can register through public event links.
- Employees can register without submitting a dish.
- Multiple dishes can be submitted under one registration.
- Registration and dish information is correctly stored in DynamoDB.
- HR can view and manage registrations and dishes.
- The Python analysis engine produces the expected findings for test scenarios.
- Outdated analysis is clearly indicated.
- Gemini can answer questions using actual event information.
- HR-only endpoints are protected.
- CSV export works.
- The application handles common invalid inputs and service failures gracefully.
- The deployed application works through its public URL.

---

## 13. Out of Scope for Initial Testing

The initial version will not include testing for:

- Employee account authentication.
- Automated email or WhatsApp notifications.
- Seating allocation.
- Oven and reheating schedules.
- Persistent Gemini conversation history.
- Large-scale load testing.
- Advanced analytics across historical events.

These are excluded because they are not part of the initial MVP.

## 14. Shared contract scenarios

These are acceptance tests to implement, not results from a running application. Antigravity should exercise the React views with mock responses. Codex should verify the same HTTP outcomes, stored records and rollback behaviour using Python tests. Use the [operation matrix](API_CONTRACT.md#operations) for routes and the [error identifiers](API_CONTRACT.md#error-identifiers) for failures.

### Common fixture

Use the event input from API section 4.1 with `maxParticipants` set to 2. Freeze time at `2027-01-12T17:59:59Z`. Start each independent scenario with an empty Open event unless the row specifies a different state. Use synthetic records only. For the contribution scenario submit the registration from section 3.2. For a second attending registration use:

    {
      "employeeName": "Sam",
      "rsvpStatus": "Attending",
      "bringingDish": false
    }

| Scenario | Expected result |
|---|---|
| Public access | Draft and missing GET return 404. Open, Closed and Completed GET return only the public fields. Only unexpired Open accepts submissions. |
| Lifecycle | Draft → Open → Closed → Open succeeds before expiry. Open → Completed fails with `INVALID_TRANSITION`. Closed → Completed succeeds at event end. Editing a completed event returns `EVENT_LOCKED`. |
| Office clock | A deadline entered as 23:30 IST is 18:00 UTC. Accept at the frozen time and reject exactly one second later with `REGISTRATION_CLOSED`, regardless of browser zone. |
| Credentials | Missing or ID token returns 401. Valid access token outside HR returns 403. Two authorised HR users see the same event. |
| Contributions | The two sample submissions give 2 registrations, 2 attending, 1 intending to bring food, 1 Main Course and 10 estimated servings. Each returns 201. |
| Capacity race | With one place left, submit two attending requests concurrently. Exactly one succeeds. The other returns 409 `CAPACITY_FULL` with no child records. A decline still succeeds. |
| Capacity changes | At capacity a decline cannot be edited into attendance. Deleting an attending RSVP frees exactly one place. Lowering capacity below current attendance fails. |
| Matching names | Submit Sam twice while space remains. Preserve two IDs and show a possible duplicate only to HR. Never retry an uncertain POST automatically. |
| Intent and decline | Accept true with zero dishes. Reject false with a dish or a decline with true. HR declining an RSVP with dishes receives `DISHES_EXIST`. Delete the dishes, then send both corrected fields. |
| Classification | Accept `["Vegan"]`. Reject a scalar, an empty classification and a mixed selection. Deduplicate tags differing only by case or spacing. |
| List boundaries | Request two records with `limit=1`. First response has an opaque token, second has null. Reject a cursor from another event. Refresh changed data before computing totals. |
| CSV | One registration with two dishes plus one without yields three data rows. Escape embedded quotes and formula prefixes. Cancel export if page two fails or the event changes during collection. |
| Empty analysis | Existing event without runs returns 200 with null for latest and an empty page for history. Unknown event returns 404. |
| History | Run analysis, remove the only dish, then rerun. The first run is outdated, the second current and listed first. Updating an old alert preserves both freshness values. |
| Alert isolation | An alert from another event returns 404 under this event. A valid update preserves message and type. Setting status back to Pending fails validation. |
| Analysis boundaries | With one dish in a category out of 12 it is represented. With one out of 13 it is underrepresented. Compare servings to attendance independently of dish count. |
| Privacy | Inspect the mocked Gemini request for names, individual health data and raw submissions. None should appear. Warn on stale data and clear chat on event change. |
| Deletion recovery | Simulate an interrupted Closed event deletion. Block new writes, hide partial results and retry DELETE. Verify all children and the parent are removed before reporting success. |

For each route also verify the exact success status and response fields, mandatory authentication where applicable and a representative failure. Exercise both normal JSON errors and gateway errors without the application envelope.
