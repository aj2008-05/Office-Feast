# Office Feast — System Architecture

**Project:** Office Feast  
**Document:** Technical Architecture and System Design  
**Status:** MVP implementation baseline

---

## 1. Architecture Overview

Office Feast follows a serverless web application architecture.

The application consists of:

- React frontend hosted on AWS Amplify.
- Amazon API Gateway for HTTP communication.
- Python backend running on AWS Lambda.
- Amazon DynamoDB for persistent data storage.
- Amazon Cognito for HR authentication.
- Google Gemini API for AI-assisted explanations.

The frontend communicates with the backend through API Gateway.

The backend handles application logic, database operations, analysis, authentication checks, and Gemini integration.

Employees use public registration pages without authentication. HR users authenticate before accessing management features.

## 2. System Components

### 2.1 React Frontend

**Technology:** React

The frontend provides two interfaces:

#### HR Interface

The HR interface allows authorised users to:

- Log in.
- Create and manage events.
- View registrations.
- View dish submissions.
- Monitor event statistics.
- Run analysis.
- Review alerts.
- Interact with Gemini.
- Generate CSV reports in React from authorised event, registration and dish data. Include all records, protect cells against spreadsheet formula execution and report incomplete retrieval.

#### Employee Registration Interface

The public employee interface allows employees to:

- Open an event registration link.
- View event information.
- Enter their name and registration details.
- RSVP.
- Indicate whether they are bringing food.
- Optionally submit dishes.
- Receive submission confirmation.

Employees do not require accounts or authentication.

The frontend must not contain AWS secret keys or the Gemini API key.

### 2.2 AWS Amplify

**Purpose:** Frontend hosting.

AWS Amplify hosts the React application and provides access to the deployed website.

It serves the same frontend application to both HR and employees.

Different pages and operations are displayed according to the user's access and the requested event.

### 2.3 Amazon API Gateway

**Purpose:** Backend API entry point.

API Gateway receives HTTP requests from the React frontend and routes them to the appropriate Python Lambda handler.

It handles:

- HR management requests including registration and dish corrections.
- Public event information requests.
- Employee registrations with optional dishes.
- Analysis requests.
- Gemini assistant requests.

HR-only routes must use authentication through Amazon Cognito.

Public registration routes must remain accessible without authentication while being restricted to registration-related operations.

### 2.4 AWS Lambda

**Technology:** Python

AWS Lambda executes the backend application logic.

The backend is responsible for:

- Validating incoming requests.
- Checking authentication and permissions.
- Creating and retrieving events.
- Managing registrations.
- Managing dish submissions.
- Reading and writing DynamoDB data.
- Running the Python analysis engine.
- Communicating with Gemini.
- Returning structured responses to React.

For the initial MVP, the backend can use one Python Lambda deployment with a modular internal code structure.

The application logic should be separated into modules rather than placing everything inside one large handler.

### 2.5 Amazon DynamoDB

**Purpose:** Persistent database.

DynamoDB stores:

- Event information.
- Employee registration information.
- Dish submissions.
- Analysis findings.
- Alert statuses.
- Other required application metadata.

[Database schema](DATABASE_SCHEMA.md) defines the four tables and their indexes.

The backend uses `boto3` and the [consistent write rules](DATABASE_SCHEMA.md#consistent-writes). The event record coordinates attendance, conditional mutations, analysis freshness and deletion recovery.

The frontend must never connect directly to DynamoDB.

### 2.6 Amazon Cognito

**Purpose:** HR authentication.

Amazon Cognito handles HR login and authentication.

The MVP uses Cognito managed login with an admin-provisioned user pool for one organisation. Disable self-sign-up. Provide an app client for a browser without a client secret. Only members of the `HR` group can manage events. All members share the same event collection. The organiser's public email is contact information and grants no permissions.

1. React sends HR to Cognito managed login using the authorisation code flow with PKCE, a fresh state value and an allowed callback URI.
2. Cognito handles sign-in and password challenges. React checks state, exchanges the code using the verifier and keeps tokens out of URLs and logs. Keep tokens in memory and require sign-in again on expiry.
3. React sends the access token as `Authorization: Bearer <token>` on HR API calls. Never send an ID token in its place.
4. Configure the API Gateway JWT authoriser for the office user pool issuer and app client. Lambda checks the verified claims for `token_use=access`, the expected client and `HR` membership in `cognito:groups`. Reject invalid credentials with 401 and insufficient rights with 403. Derive parent events from stored records and verify relationships on every operation.
5. On logout clear tokens, private cached data and chat, then end the Cognito session. On 401 clear local session data and return to login. On 403 show access denied.

Employees do not use Cognito authentication.

### 2.7 Python Analysis Engine

**Purpose:** Deterministic event analysis.

The analysis engine is part of the Python backend.

It receives event information and evaluates:

- Food category distribution.
- Missing food categories.
- Similar dish submissions.
- Estimated serving sufficiency.
- Dietary conflicts.
- Potential allergen conflicts.
- Attendance and contribution information.

It produces structured analysis results for the HR dashboard.

The analysis engine must not depend on Gemini to perform calculations.

### 2.8 Google Gemini API

**Purpose:** Natural-language explanations and recommendations.

Gemini is accessed exclusively through the Python backend.

The flow is:

1. HR submits a question through the React dashboard.
2. API Gateway forwards the request to Lambda.
3. Lambda retrieves the relevant event information and analysis results.
4. Lambda selects aggregate figures and advisory summaries, excluding identifiable employee information, individual health data and raw submissions. Treat user input as data and keep the assistant read-only.
5. The backend sends the request to Gemini.
6. Gemini generates a response.
7. Lambda returns the response to the frontend.

Gemini does not connect directly to DynamoDB.

Gemini cannot modify event information or employee registrations.

The API key must be stored securely and must never be exposed in the frontend.

## 3. System Communication

The application uses HTTP-based communication between the frontend and backend.

The general request flow is:

1. React sends an HTTP request.
2. API Gateway receives the request.
3. API Gateway forwards it to Lambda.
4. Lambda validates the request.
5. Lambda performs the required operation.
6. Lambda communicates with DynamoDB or Gemini when necessary.
7. Lambda returns a structured HTTP response.
8. React updates the interface.

All database operations are performed by the backend.

## 4. Main Application Workflows

### 4.1 HR Event Creation

1. HR logs in through Cognito.
2. React obtains the Cognito access token.
3. HR submits the event creation form.
4. React sends the event information to API Gateway.
5. API Gateway validates HR authentication.
6. Lambda validates the event information.
7. Lambda stores the event in DynamoDB.
8. Lambda returns the generated `eventId`.
9. React displays the new event.
10. If the event is Draft, HR opens it using the status endpoint. React then offers the public registration link for copying.

### 4.2 Employee Registration

1. Employee opens the unique event registration URL.
2. React requests the public event information.
3. API Gateway routes the request to Lambda.
4. Lambda retrieves the relevant event from DynamoDB.
5. React displays public details for available events. For missing or Draft events show a generic unavailable page. Stop before the form for Closed, Completed or expired events.
6. Employee fills out the registration form.
7. React submits the registration information.
8. Lambda validates the form, requires `Open` status and a future deadline, and checks capacity for `Attending` responses.
9. Lambda stores the registration and optional dish information in DynamoDB.
10. Lambda returns a success response.
11. React displays a confirmation message.

No employee authentication is required.

### 4.3 HR Dashboard

1. HR authenticates through Cognito.
2. HR opens an event.
3. React requests event details, all registration and dish pages, and the latest analysis. Apply the [pagination and consistency rules](API_CONTRACT.md#page-requests).
4. API Gateway forwards the requests to Lambda.
5. Lambda retrieves the required information from DynamoDB.
6. Lambda returns structured data.
7. React displays registrations, dishes, statistics, and event information.

### 4.4 Event Analysis

1. HR selects Analyse Event.
2. React sends an authenticated analysis request.
3. Lambda retrieves the latest event information.
4. The Python analysis engine evaluates the data.
5. Structured findings are generated.
6. Lambda stores the results in DynamoDB.
7. Lambda returns the analysis results.
8. React displays findings and alerts.

### 4.5 Gemini Assistant

1. HR enters a question in the dashboard.
2. React sends the question to the backend.
3. Lambda validates HR permissions.
4. Lambda retrieves relevant event information and analysis results.
5. Lambda sends the contextual request to Gemini.
6. Gemini generates an explanation.
7. Lambda returns the response.
8. React displays the response.

## 5. API Security and Access Control

The application has two types of API operations.

### 5.1 Public Operations

Public operations do not require authentication.

They are restricted to:

- Retrieving public event details for registration or indicating that registration is unavailable.
- Submitting employee registrations.
- Submitting optional dish information as part of registration.

Public endpoints must not expose:

- Employee registration lists.
- Private employee information.
- HR dashboard information.
- Analysis results.
- Gemini management operations.
- Event modification operations.

### 5.2 Protected HR Operations

HR operations require valid authentication.

Protected operations include:

- Creating events.
- Updating events.
- Opening and closing events.
- Deleting events and their associated records.
- Viewing, editing and deleting registrations and dishes for authorised events.
- Retrieving the data React uses for CSV export.
- Running analysis.
- Managing alerts.
- Using the Gemini assistant.
- Completing events under the [lifecycle rules](PROJECT_SPEC.md#42-event-status).

The backend must validate permissions and enforce the event state before performing these operations. The frontend must apply the same [action restrictions](PROJECT_SPEC.md#42-event-status) when displaying controls.

## 6. Error Handling

The backend must return meaningful error responses.

Examples include:

- Invalid registration data.
- Event not found.
- Event registration closed.
- Registration deadline passed.
- Participant capacity reached.
- Invalid authentication token.
- Unauthorised HR operation.
- Database operation failed.
- Gemini API unavailable.

The frontend must display understandable error messages rather than exposing internal backend errors.

## 7. Environment Variables and Secrets

Service credentials must remain on the backend. Public Cognito configuration and the API base URL may be present in React.

Examples include:

- Gemini API key.
- AWS configuration where applicable.
- Other service credentials.

Secrets should be stored using an appropriate secure configuration mechanism, such as AWS Secrets Manager or securely managed Lambda environment configuration.

Frontend configuration may contain public application URLs and other non-secret settings.

No secret keys should be committed to GitHub.

## 8. Deployment Architecture

The intended deployment architecture is:

- React frontend → AWS Amplify Hosting.
- HTTP API → Amazon API Gateway.
- Python backend → AWS Lambda.
- Persistent storage → Amazon DynamoDB.
- HR authentication → Amazon Cognito.
- AI service → Google Gemini API.

The frontend and backend are deployed independently.

The frontend communicates with the deployed API Gateway URL.

## 9. Architectural Constraints

The following rules must be maintained:

1. React must not access DynamoDB directly.
2. React must not call Gemini directly.
3. Gemini must only be called from the backend.
4. Employee registration endpoints must not require authentication.
5. HR management endpoints must require authentication.
6. Public endpoints must not expose private event information.
7. The Python analysis engine must perform deterministic calculations.
8. Gemini must explain actual data and analysis results.
9. All sensitive credentials must remain outside the frontend.
10. Database operations must be handled by the backend.

## 10. Future Scalability

The architecture should allow future improvements without requiring a complete redesign.

Possible future enhancements include:

- Multiple specialised Lambda functions.
- Employee authentication.
- Email notifications.
- Persistent AI conversation history.
- Advanced analytics.
- Additional reporting features.

These are not part of the initial MVP.

---

**End of System Architecture**
