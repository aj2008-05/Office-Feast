# Office Feast — Development Plan

**Project:** Office Feast  
**Document:** Development Roadmap and Implementation Sequence  
**Status:** MVP implementation baseline

---

## 1. Development Objective

The objective is to develop a functional MVP of Office Feast within the hackathon timeline.

Development will follow an incremental approach. Each phase must produce a working and testable result before the next phase begins.

The application will use:

- React for the frontend.
- Python for the backend.
- AWS Lambda for backend execution.
- Amazon API Gateway for HTTP endpoints.
- Amazon DynamoDB for data storage.
- Amazon Cognito for HR authentication.
- AWS Amplify for frontend hosting.
- Google Gemini API for AI-assisted explanations.

## 2. Development Principles

1. Build the simplest working version before adding enhancements.
2. Complete and test core functionality before integrating AI.
3. Keep frontend and backend responsibilities separate.
4. Use the approved API contract when connecting frontend and backend.
5. Keep AWS credentials and API keys secure.
6. Test every major feature before integration.
7. Avoid unnecessary dependencies and overengineering.
8. Preserve working code when making changes.
9. Keep the GitHub main branch stable.
10. Do not deploy or modify real AWS resources without approval.

## 3. Development Phases

The ten phases below describe the whole project. Frontend planning stages are local milestones and do not change this sequence. Any mock responses must match the [API contract](API_CONTRACT.md). Use [section 11](API_CONTRACT.md#11-integration-reference) for wire formats. Run the [shared scenarios](TESTING_PLAN.md#14-shared-contract-scenarios) against mocks and handlers before integration.

### Phase 1 — Project Foundation

**Objective:** Prepare the development environment and application structure.

Tasks:

- Configure the React frontend project.
- Configure the Python backend project.
- Establish the backend folder structure.
- Establish the frontend folder structure.
- Configure environment variables.
- Verify ignore rules for Python, frontend dependencies, build outputs and local secrets. Obtain owner approval before modifying shared configuration.
- Install required dependencies.
- Create basic application entry points.
- Verify that the frontend and backend can run locally.

Expected result:

- React application runs locally.
- Python backend runs locally.
- Both projects have a clean and understandable structure.

### Phase 2 — Database and Backend Foundation

**Objective:** Establish the backend and persistent data storage.

Tasks:

- Configure DynamoDB.
- Implement database access functions.
- Implement event data storage.
- Implement employee registration storage.
- Implement dish submission storage.
- Implement HR authentication and authorisation.
- Enforce the single-office Cognito `HR` group and check resource relationships.
- Implement input validation.
- Implement error handling.

Expected result:

- Backend can create and retrieve events.
- Registration information can be saved and retrieved.
- Dish information can be saved and retrieved.
- HR-only operations are protected.

### Phase 3 — Event Management Backend

**Objective:** Implement the complete event management functionality.

Tasks:

- Create events.
- Retrieve event details.
- Update event details.
- Open and close registrations.
- Complete events.
- Support confirmed event deletion with cleanup of related records.
- Generate a unique event ID for the registration link.
- Validate registration deadlines.
- Apply the optional attendance limit to `Attending` RSVPs.
- Retrieve historical events.

Expected result:

HR can manage the complete event lifecycle through backend endpoints.

### Phase 4 — Employee Registration Backend

**Objective:** Implement the public registration workflow.

Tasks:

- Retrieve publicly displayable event information.
- Accept employee registration submissions.
- Accept RSVP information.
- Accept optional dish submissions.
- Support multiple dishes per registration.
- Validate required fields.
- Accept registrations only for `Open` events before the deadline. Recheck attendance capacity on submission.
- Preserve same-name submissions. Show possible duplicates in the HR view using the [registration rules](PROJECT_SPEC.md#54-registration-rules).
- Apply transactional capacity checks on public submissions and HR edits. Advance source timestamps on additions, changes and deletions.
- Implement authorised HR listing, correction and deletion of registrations and dishes. Remove related dishes when deleting a registration.
- Store registration and dish information.

Expected result:

Employees can submit their registration and optional dish information without authentication.

### Phase 5 — HR Dashboard Frontend

**Objective:** Build the main HR management interface.

Tasks:

- Add a sign-in entry point, managed login callback, access-denied view and logout.
- Create HR dashboard layout.
- Create event listing page.
- Create event creation form.
- Create event details page.
- Create registration management interface.
- Create dish management interface.
- Add search, filters, duplicate review and full pagination.
- Add event status controls and support copying the registration link.
- Prepare the authorised registration and dish views needed for CSV export.
- Require confirmation before deleting events.

Expected result:

HR can manage events and view all relevant registration and dish information through the frontend.

### Phase 6 — Employee Registration Frontend

**Objective:** Build the public-facing employee registration form.

Tasks:

- Create event information page.
- Display all relevant event details.
- Create employee registration form.
- Implement RSVP selection.
- Implement the option to bring or not bring a dish.
- Display dish submission fields conditionally.
- Allow zero or more dishes when `bringingDish` is true and no dish entries when false.
- Add dietary preference and allergy fields.
- Use office time for display and enforce the same validation as the API. Handle full capacity, deadlines and disabled links.
- Display submission confirmation.

Expected result:

An employee can open a registration link, view event information, RSVP, optionally submit dishes, and receive confirmation.

### Phase 7 — Python Analysis Engine

**Objective:** Implement deterministic analysis of event information.

Tasks:

- Analyse food category distribution.
- Identify missing categories.
- Identify underrepresented categories.
- Detect potentially similar dish submissions.
- Calculate estimated total servings.
- Compare estimated servings with confirmed attendance.
- Identify potential dietary conflicts.
- Identify potential allergen conflicts.
- Generate structured analysis findings.
- Start alerts as `Pending` and support HR status updates.
- Retain analysis history, display the latest run and flag outdated results after registration or dish changes.

Expected result:

HR can initiate event analysis and receive structured findings based on actual event data.

### Phase 8 — Gemini AI Integration

**Objective:** Integrate Gemini as an explanatory assistant.

Tasks:

- Configure secure Gemini API access.
- Implement backend Gemini integration.
- Provide Gemini with relevant event information.
- Provide Gemini with Python analysis results.
- Implement natural-language question handling.
- Display AI responses in the HR dashboard.
- Handle API errors and invalid responses.
- Ensure Gemini does not invent event information.

Expected result:

HR can ask questions about an event and receive explanations based on stored information and Python analysis results.

### Phase 9 — Integration and Testing

**Objective:** Ensure that all components work together.

Tasks:

- Connect React frontend to backend endpoints.
- Compare all 19 operations with the contract, including error identifiers, empty states and pagination.
- Test database operations.
- Test HR authentication.
- Test public registration access.
- Test event permissions.
- Test registration and dish submissions.
- Test analysis results.
- Test Gemini responses.
- Generate CSV in React from complete, authorised event data and test spreadsheet formula protection.
- Test invalid inputs and error handling.
- Fix integration issues.

Expected result:

The complete Office Feast workflow works reliably from the frontend to the database and AI integration.

### Phase 10 — AWS Deployment and Demonstration

**Objective:** Prepare the application for the hackathon demonstration.

Tasks:

- Configure required AWS resources.
- Deploy backend functions using AWS Lambda.
- Configure Amazon API Gateway.
- Configure DynamoDB.
- Configure Amazon Cognito.
- Deploy frontend using AWS Amplify.
- Configure environment variables and secrets.
- Verify deployed application connectivity.
- Perform final end-to-end testing.
- Prepare sample event and registration data.
- Prepare the demonstration sequence.

Expected result:

Office Feast is deployed and ready for demonstration.

## 4. Development Priorities

Development must follow this priority order.

**Priority 1 — Essential functionality**

- HR authentication.
- Event creation and management.
- Unique registration links.
- Employee registration.
- RSVP.
- Optional dish submissions.
- DynamoDB storage.
- HR dashboard.

**Priority 2 — Core intelligence**

- Food category analysis.
- Serving calculations.
- Dish similarity detection.
- Dietary and allergen conflict detection.
- Structured alerts.

**Priority 3 — AI integration**

- Gemini API integration.
- Natural-language questions.
- Analysis explanations.
- Recommendations.

**Priority 4 — Finalisation**

- CSV export.
- Final error handling and security checks.
- AWS deployment.
- Demonstration preparation.

If development time becomes limited, Priority 1 must be completed before spending time on lower-priority features.

## 5. Testing Strategy

Each phase must be tested independently.

Testing includes:

- Unit testing for Python backend functions.
- Testing database operations.
- Testing API endpoints.
- Testing React forms and interfaces.
- Testing event permissions.
- Testing registration validation.
- Testing analysis calculations.
- Testing Gemini integration.
- End-to-end workflow testing.

The application must not be considered complete simply because the frontend looks functional.

Data must be correctly stored, retrieved, validated, and displayed.

## 6. Git and Collaboration Workflow

The repository uses the following branches:

- `main` — Stable, approved project version.
- `feature/backend` — Backend implementation.
- `feature/frontend` — Frontend implementation.
- `docs/project-documentation` — Project documentation.

Development changes must be made on their respective feature branches.

The general workflow is:

1. Understand the assigned task.
2. Inspect the existing project.
3. Implement the changes in the assigned files.
4. Run relevant tests.
5. Report modified files and test results.
6. Review changes.
7. The owner oversees merging approved changes and integrating completed features into `main` through pull requests.

Shared documentation must remain consistent with the approved project specification, architecture, database schema, and API contract.

No agent may independently commit, push, merge, or change branches without explicit permission.

## 7. Definition of Completion

A development phase is complete when:

- Its assigned functionality is implemented.
- Relevant tests have been executed.
- No known critical errors remain.
- Dependencies are documented.
- Instructions for running the implementation are provided.
- Integration requirements are documented.
- The changes have been reviewed and approved.

## 8. Final Project Milestone

The final milestone is a complete demonstration of the following workflow:

1. HR logs in.
2. HR creates an event.
3. HR opens registration and shares the event link.
4. An employee opens the link.
5. The employee views event information.
6. The employee submits their name and RSVP.
7. The employee optionally submits one or more dishes.
8. The backend stores the information in DynamoDB.
9. HR views the updated dashboard.
10. HR runs event analysis.
11. Python generates structured findings.
12. Gemini explains the findings.
13. HR reviews the recommendations.

The application is considered ready when this complete workflow operates reliably in the deployed environment.

---

**End of Development Plan**
