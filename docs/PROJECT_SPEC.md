# Office Feast — Project Specification

**Project:** Office Feast  
**Document:** Product Requirements and MVP Scope  
**Status:** MVP implementation baseline

---

## 1. Project Overview

Office Feast is a web-based office potluck management platform that helps HR teams organise food-sharing events, coordinate employee participation, monitor food contributions, and identify potential food distribution and dietary conflicts.

The platform has two primary interfaces:

1. **HR Dashboard:** Allows HR to create and manage events, monitor employee registrations, analyse food contributions, review alerts, and interact with an AI assistant.
2. **Employee Registration Form:** Allows employees to view event details, RSVP, and optionally register dishes through a unique event link.

The system combines a React frontend, Python backend, AWS cloud infrastructure, a rule-based analysis engine, and Google's Gemini API.

The main objective is to simplify potluck organisation while providing useful data-driven insights to HR.

## 2. User Roles

Office Feast has two user roles.

### 2.1 HR / Event Organiser

HR users are responsible for managing potluck events.

They can:

- Log in to the HR dashboard.
- Create new events.
- Edit event details.
- Open and close registrations.
- Generate and share unique registration links.
- View, correct or remove registrations for events they are authorised to manage.
- View, correct or remove submitted dishes.
- Monitor attendance and food contributions.
- View dietary preferences and declared allergens.
- Run event analysis.
- Review alerts and recommendations.
- Interact with the Gemini AI assistant.
- Export event information as CSV.
- View historical events and basic reports.
- Mark events as completed.
- Delete events after confirmation, including their registrations, dishes and analysis history.

Multiple HR users may manage the same event.

### 2.2 Employee / Participant

Employees do not require accounts or login credentials.

They can:

- Open an event registration link.
- View all relevant event information.
- Enter their name and basic registration details.
- RSVP to the event.
- Indicate whether they intend to bring a dish.
- Optionally submit one or more dishes.
- Provide dietary preferences and declared allergies.

Employees are not required to bring food to attend an event.

Employees do not have access to an employee dashboard or other employees' registration information.

Questions regarding the event must be directed to the HR contact displayed on the registration page.

## 3. HR Authentication

HR users authenticate using Amazon Cognito.

Only authenticated and authorised HR users can access the management dashboard.

HR permissions must be checked by the backend.

The MVP serves one organisation. Admin-provisioned members of the Cognito `HR` group share access to all events in that deployment. Public sign-up is disabled. Keep different organisations in separate deployments.

Employee authentication is not required.

## 4. Event Management

HR users create events through an event creation form.

### 4.1 Event Information

Each event must contain:

- Event name
- Event description
- Event date
- Start time
- End time
- Venue
- Registration deadline
- Event organiser name
- HR contact email (`organiserEmail`)
- Optional HR contact phone number (`organiserPhone`)
- Optional maximum participant count

Display only the public fields in section 5.1. Keep capacity and internal metadata on the HR dashboard.

Use `Asia/Kolkata` (IST, UTC+05:30) for the single office. Interpret `eventDate` (`YYYY-MM-DD`), `startTime` and `endTime` (`HH:mm`, 24-hour) in that zone. Require a real calendar date and same-day start before end. Label times with the office zone even on devices elsewhere. Convert the deadline from office time to a UTC instant ending in `Z` before submission and back for display. For example, 12 January 2027 at 23:30 IST is `2027-01-12T18:00:00Z`. Require the deadline to precede event start.

Employees should not need to contact HR to discover basic information such as the date, time, venue, or registration deadline.

### 4.2 Event Status

Events have the following statuses:

- **Draft:** Event is being prepared and is not available for registration.
- **Open:** Employees can register before the deadline, subject to the attendance limit in section 5.4.
- **Closed:** New registrations and dish submissions are disabled.
- **Completed:** Event has taken place and is retained for historical reference.

| Current state | Allowed next state | HR actions |
|---|---|---|
| New | `Draft` by default or `Open` | Supply the full event form. |
| `Draft` | `Open` | Edit or delete. Public GET returns 404. |
| `Open` | `Closed` | Edit and manage contributions. Close before deleting. |
| `Closed` | `Open` or `Completed` | Edit, correct submissions or delete after confirmation. |
| `Completed` | None | Read-only archive. Allow viewing, CSV and read-only assistant questions. |

Opening or reopening requires a future deadline. Expiry stops public submissions without changing status. Completion requires the event end time to have passed or been reached. Reject all unlisted transitions including same-state updates. Use the status endpoint for transitions. HR may run analysis and update alert statuses only in `Open` or `Closed`. Review stale results before completion because the archive cannot be rerun. Require explicit confirmation for every event deletion.

### 4.3 Registration Links

- React builds the public URL from the configured frontend origin and `/register/{eventId}`. Use an unguessable server-generated ID. This browser path is distinct from the HTTP API.
- HR can copy and share the URL once registration opens. Closed, expired and completed links display event details with submissions disabled.
- The link opens the event information and registration page.
- The registration page displays the event's relevant details.
- Employees can submit the form without logging in.
- Closing an event disables new submissions.

The registration link must not expose the HR dashboard or private event management information.

## 5. Employee Registration Form

The employee registration form is the primary employee-facing interface.

It must be simple, mobile-friendly, and easy to complete.

### 5.1 Event Information Display

Before the registration form, employees must be able to see:

- Event name
- Event description
- Date
- Start and end times
- Venue
- Registration deadline
- HR organiser or contact person
- HR contact information

This ensures employees have the information needed to attend the event.

### 5.2 Registration Fields

The form collects:

- Employee name
- Department (optional)
- RSVP status:
  - Attending
  - Not Attending
- Bringing a dish?
  - Yes
  - No
- Dietary preferences (optional list)
- Declared allergies or dietary restrictions (optional list)
- Additional comments (optional)

Employees who select that they are not bringing a dish can submit the form without entering any dish information.

### 5.3 Dish Submission

Dish information is collected only when an employee indicates that they intend to bring food.

Each dish contains:

- Dish name
- Food category
- Ingredients
- Declared allergens
- Estimated servings
- Dietary classification
- Optional notes

`bringingDish` records intent. With `false`, submit no dish entries. With `true`, zero, one or multiple dishes are valid. Each submitted dish must have a positive estimated serving count.

Use these exact category values in forms, API requests, storage and analysis:

1. Starters
2. Main Course
3. Rice and Breads
4. Desserts
5. Beverages
6. Snacks

`dietaryClassification` is an array with exactly one label. Use a single-select control and preserve the array on the wire.

- Vegetarian
- Non-vegetarian
- Vegan
- Other / Not specified

Use free-text tags for `dietaryPreferences`, `allergies`, `ingredients` and `declaredAllergens`. Allow suggestions and custom entries. Trim, collapse whitespace and remove case-insensitive duplicates, preserving the first spelling. Require at least one ingredient. An empty allergen list means no declaration and gives no assurance of safety. Submit up to ten dishes per registration.

### 5.4 Registration Rules

- Submitting a registration does not require submitting a dish.
- Employees can RSVP without contributing food.
- Dish information is optional.
- The form is available only while the event is open and before the registration deadline. The server clock decides whether a submission is on time.
- At capacity, reject additional `Attending` registrations. `Not Attending` responses do not use a place and remain valid while registration is open before the deadline.
- Employees receive an on-screen confirmation after successful submission.
- Employees do not need an account or email verification.

The MVP does not provide employees with a self-service registration editing interface.

If an employee needs to correct or change a submission, they must contact HR. HR can make the necessary corrections through the management dashboard.

- A `Not Attending` RSVP must have `bringingDish: false` and zero dishes. Clear hidden dish fields before sending the form and reject inconsistent payloads on the server.
- Accept matching names as separate submissions when capacity permits. Flag matching normalised names and departments within an event for HR review, including two missing departments. Compare trimmed, whitespace-collapsed, case-insensitive values. Never disclose a match publicly or automatically merge employees. Count each accepted record until HR resolves it.
- HR can correct existing submissions while Open or Closed, including after the public deadline. If dishes exist, remove them explicitly before changing intent to false or declining attendance. Reject the edit without modifying anything until then. When declining, send both fields together if intent was true. Removing the last dish preserves intent.
- The public submission is the only way to add dishes. HR can edit or remove existing dishes. Deleting a registration after confirmation removes all its dishes. An employee needing a replacement submission should coordinate with HR while registration is open and capacity allows.

## 6. HR Dashboard

The HR dashboard is the central management interface.

### 6.1 Event Overview

For each event, the dashboard displays:

- Total registrations
- Confirmed attending employees
- Employees not attending
- Total submitted dishes
- Estimated total servings
- Number of employees bringing food
- Number of employees not bringing food
- Food category distribution
- Dietary preference distribution
- Missing or underrepresented categories
- Potential dietary conflicts
- Potential allergen conflicts
- Recent registration activity

Count all accepted registrations for RSVP totals. Count food intent and dietary preferences among attending registrations only. Count each submitted dish once and sum its estimated servings. A person with intent and zero dishes counts toward intent only. Recent activity uses the five newest registrations by creation time. Show live counts from complete records separately from timestamped analysis. If no analysis exists, show an invitation to analyse where permitted.

### 6.2 Registration Management

HR can:

- View registrations for the selected authorised event.
- Search employee names.
- Filter by RSVP status.
- Filter by department.
- View individual registration information.
- See whether an employee intends to bring food.
- View associated dish submissions.
- Correct or remove registrations when necessary.

### 6.3 Dish Management

HR can:

- View all submitted dishes for the selected event.
- View ingredients and declared allergens.
- View estimated servings.
- Filter dishes by category.
- Monitor food distribution.
- Identify similar dish submissions.
- Correct or remove individual dishes.

### 6.4 Reports and Export

HR can export event information as CSV.

React generates the CSV from complete, authorised registration and dish data as described in the [API contract](API_CONTRACT.md#csv-export).

### 6.5 Historical Events

HR can access completed events and view their basic reports.

Advanced historical analytics are outside the initial MVP.

## 7. Python Analysis Engine

The Python backend contains a deterministic event analysis engine.

It evaluates stored event information and generates structured findings for HR.

The engine must perform calculations and rule-based checks independently of Gemini.

### 7.1 Food Category Analysis

- Identify missing food categories.
- Identify underrepresented categories.
- Evaluate overall food distribution.

For each of the six categories, zero dishes means missing. A positive count below half the six-category mean is underrepresented (`count * 12 < totalDishes`). Use dish counts, independent of serving size. With zero dishes show one summary instead of six warnings.

### 7.2 Dish Similarity Analysis

- Identify potentially duplicate or similar dish submissions.
- Flag similar dish names for HR review.

Normalise case, replace punctuation with spaces and collapse whitespace. Flag identical nonempty normalised names or pairs where the number of shared unique words divided by the number of unique words in either name combined is at least 0.8. Ignore empty word sets. Review each pair once. Never merge automatically.

### 7.3 Serving Sufficiency

- Calculate estimated total servings.
- Compare estimated servings against confirmed attending employees.
- Identify potential shortages.
- Identify potential excess contributions.

For positive attendance, use one estimated serving per attendee as a simple comparison. Report below, equal or above attendance as possible shortage, matching estimate or possible surplus. With zero attendees report insufficient attendance data. The comparison cannot establish a balanced meal.

### 7.4 Dietary and Allergen Analysis

Compare:

- Employee-declared allergies.
- Employee-declared dietary restrictions.
- Declared dish ingredients.
- Declared dish allergens.
- Dish dietary classifications.

Check only attending employees. Compare normalised allergy tags with complete ingredient and declared allergen tags using exact matches. Flag a Vegetarian preference against Non-vegetarian dishes and a Vegan preference against Vegetarian or Non-vegetarian dishes. Flag unspecified classifications for review when a dietary preference exists. For custom preferences without a defined rule, report that manual review is needed. Do not infer that a lack of matches establishes suitability.

The system cannot guarantee food safety or detect undeclared ingredients and cross-contamination.

### 7.5 Registration Analysis

Identify:

- Employees with an `Attending` RSVP.
- Employees with a `Not Attending` RSVP.
- Employees attending without submitting a dish.

Not bringing food must never be treated as an incomplete registration.

### 7.6 Recommendations

The engine can recommend:

- Contributions to missing categories from the six supported options.
- Categories requiring more contributions.
- Potentially insufficient serving quantities.
- Areas requiring HR attention.

All recommendations are advisory.

The system must not autonomously assign dishes or modify employee registrations.

### 7.7 Analysis Execution

HR initiates analysis using an **Analyse Event** action.

The engine analyses the latest available event data.

HR can rerun analysis in Open or Closed events. Adding, editing or deleting a registration or dish makes earlier results outdated, even when the changed item was the last one.

The dashboard must display the time of the latest analysis and indicate if the stored results are outdated.

### 7.8 Alert Management

`findings` contains summary strings. Issues requiring review appear in `alerts` with `alertId`, `type`, `message` and `status`. New alerts start as `Pending`.

Use `Category Imbalance`, `Similar Dishes`, `Serving Estimate`, `Dietary Review` or `Allergen Review` as alert types. Create one alert per type requiring review, up to five per run. Category gaps or underrepresentation, similar pairs, serving shortages and dietary or allergen review flags require alerts. Show a possible serving surplus as a finding only. With zero attendees, show a serving finding without an alert. Summarise counts and recommended HR checks without employee identities. Keep at most one summary string per type in findings. Limit each message and finding to 1,000 characters.

HR can mark alerts as:

- Reviewed
- Resolved
- Ignored

Changing an alert's status must not modify the original registration or dish information.

## 8. Gemini AI Assistant

Gemini provides a natural-language interface for understanding event information and Python analysis results.

Gemini is an explanatory assistant, not the primary analysis engine.

### 8.1 Example Questions

HR can ask:

- How many employees are attending?
- Which food categories are missing?
- Are there any potential ingredient and allergy conflicts?
- Do we have enough estimated servings?
- Summarise the dietary requirements of attendees.
- Which categories need more contributions?
- What should HR prioritise before the event?
- Give me an overview of the event.

### 8.2 Gemini Responsibilities

Gemini must:

- Use actual event information retrieved by the backend.
- Use Python analysis results when explaining analytical findings.
- Avoid inventing employees, registrations, dishes, or ingredients.
- Clearly distinguish confirmed information from estimates.
- Present recommendations as suggestions.
- Leave all final decisions to HR.

Gemini must not:

- Invent missing event information.
- Replace Python calculations with unsupported estimates.
- Guarantee food or allergen safety.
- Automatically assign dishes.
- Modify registrations or event information.
- Perform administrative actions.

### 8.3 Conversation History

The dashboard displays the current event session’s conversation. Each assistant request contains a single question. The API does not promise recall of earlier messages.

Persistent conversation history across separate sessions is outside the initial MVP.

### 8.4 Backend Integration

All Gemini API requests must originate from the Python backend.

The Gemini API key must never be exposed in the React frontend or committed to GitHub.

## 9. Notifications

Automated notifications are outside the initial MVP.

Excluded:

- Registration confirmation emails.
- Automated HR email notifications.
- WhatsApp messaging.
- Automated reminders.

Employees receive on-screen confirmation after submitting the registration form.

Questions and requests for corrections are handled directly by HR using the contact information displayed on the event page.

## 10. Technology Stack

### Frontend
- React
- Responsive web interface
- Modern SaaS design

### Backend
- Python
- AWS Lambda
- Amazon API Gateway

### Database
- Amazon DynamoDB

### Authentication
- Amazon Cognito for HR authentication only.
- No employee authentication.

### Hosting
- AWS Amplify Hosting

### AI
- Google Gemini API, accessed exclusively through the backend.

### Security
- API keys and credentials must never be exposed in frontend code.
- Secrets must never be committed to GitHub.
- Backend endpoints must validate HR authentication and event permissions.
- Public registration endpoints must validate incoming data.
- Public registration endpoints must only permit registration-related operations.
- Public users must never be able to access the HR dashboard or private event management APIs.
- Registration submissions must be validated before database writes.

## 11. MVP Exclusions

The following features are outside the initial MVP:

- Employee accounts and authentication.
- Employee dashboards.
- Invitation lists and tracking employees who have not responded.
- Employee self-service registration editing.
- Email verification.
- Automated email notifications.
- WhatsApp messaging.
- Automatic seating arrangements.
- Automatic dish assignments.
- Oven and reheating schedules.
- Custom-trained AI models.
- Complex HR system integrations.
- Persistent Gemini conversation history.
- Advanced historical analytics.
- Advanced real-time collaboration.

These features may be considered for future versions.

## 12. Primary Demonstration Workflow

The complete demonstration must follow this workflow:

1. HR logs in to the platform.
2. HR creates a potluck event.
3. HR enters all event details and contact information.
4. HR opens the event for registration.
5. The system generates a unique registration link.
6. HR shares the link with employees.
7. An employee opens the registration page.
8. The employee views all event details.
9. The employee enters their name and RSVP status.
10. The employee chooses whether to bring a dish.
11. The employee may add dish details if bringing food.
12. The backend validates and saves the submission in DynamoDB.
13. The employee receives an on-screen confirmation.
14. The HR dashboard reflects the new registration and dish information.
15. HR initiates event analysis.
16. Python analyses food categories, servings, dietary information, and potential conflicts.
17. Structured findings and alerts are displayed.
18. Gemini explains the analysis and answers HR questions using actual event data.
19. HR reviews findings and makes final decisions.

## 13. Project Success Criteria

The MVP is successful when:

- HR can securely log in.
- HR can create and manage events.
- All relevant event details are displayed on the registration page.
- Unique registration links are generated.
- Employees can submit registrations without logging in.
- Employees can RSVP without submitting a dish.
- Employees can optionally submit one or more dishes.
- Registration and dish information are stored correctly in DynamoDB.
- HR can monitor registrations and contributions.
- HR can export event information as CSV.
- Python analysis produces meaningful structured findings.
- Gemini explains analysis using actual event data.
- Public registration endpoints cannot access private HR operations.
- The complete demonstration workflow works reliably.

---

**End of Project Specification**
