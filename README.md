# ShipGuard

ShipGuard will help a developer investigating a Jira bug answer three questions. What changed near the time of the incident? Has the team fixed something similar? What evidence or recovery steps should the developer ask for next? A report inside the ticket will bring together recent commits, resolved Jira bugs, Confluence runbooks, and missing diagnostic details.

**Repository status** — Steps 1–4 are implemented locally in [Forge](apps/forge/src) and [React](apps/web/src). See [winner.md](winner.md) for the current demo and verification steps and [MCP.md](MCP.md) for the editor handoff. Run `npm --prefix apps/web run dev` to try the local sample.

## Original architecture proposal

The sections below describe the early design. The current build uses Forge storage, caller-scoped requests and public Git. The proposed Express, Python and MongoDB services are outside the current demo.

Start with [the sample ticket](tests/fixtures/ticket.json) and [expected evidence card](tests/fixtures/evidence-card.json), then define the [web API contract](contracts/web-api/openapi.yaml) and [agent API contract](contracts/agent-api/openapi.yaml). The application entry points are [React](apps/web/src/main.tsx), [Express](apps/api/src/server.ts), [FastAPI](services/agent/app/main.py) and the [Forge manifest](apps/forge/manifest.yml).

## Architecture and ownership

The requested web stack is MERN (MongoDB, Express, React, Node.js). The agent runs in Python behind FastAPI. The blueprint and wireframes supply the product flow. The proposed integration uses React as the Jira panel through Forge Custom UI, Express as the application backend, and Forge as the Atlassian entry point. This keeps one panel and one analysis pipeline. A standalone website would require a separate decision about sign-in and navigation.

| Location | What to add |
| --- | --- |
| `apps/web/src/features/issue-panel/` | Ticket report, loading and partial-result states, rerun control, clarification draft and post action. |
| `apps/web/src/features/settings/` | Repository provider, owner, repository name, credential input, and risky-folder settings. |
| `apps/web/src/components/`, `apps/web/src/api/` | Shared evidence links and score displays, plus one client for panel requests through the Forge bridge. |
| `apps/api/src/routes/`, `services/`, `middleware/` (under `apps/api/src/`) | Express request handling, analysis orchestration, authenticated installation context and access checks. |
| `apps/api/src/integrations/` | `git/` retrieves commit and file metadata, `atlassian/` retrieves authorized Jira/Confluence evidence and submits approved comments, `agent/` calls FastAPI. |
| `apps/api/src/models/` | MongoDB models for installation/project repository mappings and scoped analysis results. Store only a reference to the repository credential. |
| `services/agent/app/api/`, `schemas/` (under `services/agent/app/`) | FastAPI routes and Python models validated against the agent contract. |
| `services/agent/app/engines/` | Four Python packages will own deterministic analysis. `triage/` masks secrets and checks ticket completeness, `git/` scores risky paths, `history/` ranks resolved issues, and `runbooks/` ranks pages and selects recovery steps. |
| `services/agent/app/synthesis/` | Combine engine results into a hypothesis and draft questions. Keep evidence references and a deterministic fallback. |
| `apps/forge/src/` | `resolvers/` connects panel requests to Express, `actions/` adapts Rovo requests, and `triggers/` handles issue-created and issue-updated events. Declare MCP exposure against the same investigation action in the Forge manifest. |
| `contracts/web-api/`, `contracts/agent-api/` | Versioned request, response and error examples at the product and Python service boundaries. |
| Each app or service's `tests/`, plus root `tests/fixtures/` and `tests/e2e/` | Component and service tests close to their code, shared synthetic incident data and complete user journeys at the root. |

## Follow one ticket

1. **Configure the project.** An authorized maintainer opens Settings, selects GitHub or Bitbucket, maps the Jira project to a repository, and sets risky paths such as `auth/` or `migrations/`. Express saves the mapping in MongoDB and puts the token in the selected secret store. Return only the credential's configured status to the panel.
2. **Open a bug.** The Jira panel requests an analysis using the issue identity from Forge. A Rovo investigation requests the same operation. Express verifies the caller and site, checks access to the issue, and reads its summary, description, comments, timestamps, and component.
3. **Prepare context.** Express passes the ticket to the private FastAPI preparation route. Python masks credentials, checks for stacktrace, reproduction steps, environment and error codes, and returns sanitized search terms and completeness details. Keep raw text out of logs, persistent storage and model prompts.
4. **Check for reusable evidence.** Look up the result by installation, issue revision, project configuration version and analysis version. Use a freshness limit for changing sources. Recheck access to linked evidence before returning cached results. An explicit rerun bypasses the cache. An issue update invalidates the affected result.
5. **Collect and rank evidence.** On a cache miss, Express retrieves three sets of candidates concurrently using the caller's authorized scope. Fetch commits and changed paths in the 48 hours leading up to issue creation, resolved issues matching symptoms or component through JQL, and matching Confluence pages through CQL. Pass sanitized evidence and its source links to Python. Python ranks matches and records the reason for each one. A provider failure gets its own status so an outage is distinguishable from an empty search.
6. **Compose the report.** Python combines completeness and blast-radius findings with evidence-linked hypotheses, recovery steps, and missing questions. An optional model may summarize the findings. If synthesis fails, return the deterministic report. Express stores the sanitized result and returns it to the caller.
7. **Act on it.** React displays the verdict, confidence, completeness score, suspect commits, past bugs, runbook and missing information. A developer can rerun the analysis or review and post questions. Rovo can explain the same evidence or draft an editable reply. Only an explicit post action writes a Jira comment. Give that operation a request ID so retries can be reconciled with an existing comment. The planned MCP investigation returns structured read-only context after the site administrator enables access.

## Agree on the contracts first

Use one synthetic ticket, such as the wireframe's checkout failure, to define an example response before writing a screen or integrating a provider. The following operation names are proposed contract names.

| Operation | Input | Output and side effects |
| --- | --- | --- |
| `saveConfig` | Authorized project context, provider, repository, risky paths, optional replacement credential | Safe settings summary and a new configuration version. |
| `analyzeIssue` | Authorized issue context and rerun flag | Evidence card or a scoped error. A successful analysis may populate the cache. |
| `prepareTicket` (private FastAPI) | Ticket text, component and incident timestamp | Redacted ticket, search terms, missing fields and completeness score. |
| `assessEvidence` (private FastAPI) | Prepared ticket, risky paths, source statuses and evidence candidates | Ranked findings, verdict, questions and evidence references. |
| `draftMissingInfoReply` | Current missing fields and report identifier | Editable draft text. |
| `postClarification` | Issue context, approved text and request ID | Jira comment identifier or an actionable failure. |

In the card contract, define `rootCauseHypothesis`, `suspectCommits`, `matchedIncidents`, `runbookSteps`, `missingQuestions`, `verdict`, `confidenceScore`, `completenessScore`, and per-source status. Each cited finding needs a stable source ID and link. Completeness measures diagnostic details present out of 100. Confidence describes support for the hypothesis. Agree on scoring weights, verdict thresholds and insufficient-evidence behavior before implementing either score. The percentages in the wireframe are examples.

## Build order and handoffs

| Stage | Work and suggested owner | Ready to move on when |
| --- | --- | --- |
| 1. Contract and setup, both developers | Agree on the example card, authorization path, secret store and first Git provider. Prepare a Jira/Confluence development site and sample repository. Fill in the manifests and entry points listed below. | Both stacks validate the same example. A panel opened on a development ticket can make an authenticated round trip through Express to FastAPI. |
| 2. First working report, agent/backend developer | Implement redaction and completeness first. Wire one ticket through Express, Python and MongoDB. The React developer can build the five report sections against the shared fixture in parallel. | An incomplete ticket shows the specific missing fields, and reopening it returns the scoped cached report. |
| 3. Evidence sources, agent/backend developer | Add Git retrieval and risk scoring, then resolved Jira history, then runbook search. Add per-source tests before combining results. Implement synthesis last. | Each finding links to its source. A failed provider or unavailable model still produces a usable partial report. |
| 4. User actions, UI/integration developer | Complete settings, rerun, draft/edit/post, issue events, Rovo actions and MCP exposure. Connect each surface to the same Express operation. | The panel and chat agree on evidence. Drafting leaves the ticket untouched until approval. An authorized MCP client receives the matching structured report. |
| 5. Integration and release, both developers | Exercise failure paths and permissions, build the React assets, deploy the two services, package the panel with Forge, then install on the test site. | A fresh installation completes the demo three times, including a rerun and one approved comment per posting action. |

### Local setup and build recipe for the implementation phase

1. Install Node.js LTS, npm, Python with virtual environment support, MongoDB (local or hosted) and the Forge CLI. Select supported versions together and record them in the manifests. Arrange a development site, test user, read access to the sample repository, and a Confluence runbook the user can read.
2. Add a root npm workspace for `apps/web`, `apps/api` and `apps/forge`, with package manifests and a lockfile. In React add an HTML entry, React root, asset build configuration, and development/build/test scripts. In Express add a server entry, MongoDB connection, configuration loader, and development/test scripts. In Python add `services/agent/pyproject.toml`, FastAPI/Uvicorn dependencies, a test dependency group and `app/main.py`.
3. Add local configuration examples alongside the service that reads each value. Express needs the MongoDB URI, FastAPI base URL, authenticated service credentials and access to the secret store. FastAPI needs its service identity and, if selected, model configuration. Forge needs the reachable Express endpoint and installation/auth settings. The browser receives only public configuration.
4. From the root run `npm ci` once the lockfile exists. In `services/agent/` create and activate a virtual environment, install the package with its test dependencies, then run `uvicorn app.main:app --reload`. Start MongoDB or connect to the configured development database. From the root run `npm run dev --workspace apps/api`, then `npm run dev --workspace apps/web` for fixture-driven UI development.
5. To test inside Jira, build the UI with `npm run build --workspace apps/web`. Configure that build to emit the static resource referenced by `apps/forge/manifest.yml`. Make Express reachable from the Forge development environment and authenticate requests at both service boundaries. From `apps/forge/`, register the development app, lint the manifest, deploy, and install it on the development site. Check the manifest's issue panel, resolver functions, events, agent, actions, MCP exposure, scopes and remote configuration against the supported Forge modules at implementation time.
6. Run the npm test scripts and Python suite before packaging. Deploy FastAPI and Express with their production configuration, point Forge at the deployed API, rebuild the React resource, then lint and deploy Forge. Verify the installed app using a real test issue. Record environment-specific commands and selected versions here when the tooling exists.

## Acceptance walkthrough

Prepare a repository with a recent risky change and an older change outside the window, three resolved bugs, two new tickets (one missing key details), and one linked runbook. Check that the risky change appears with its age and path, the older change falls outside the search, and the runbook and prior bug open for the current user. Repeat with no matching commits, inaccessible runbook content and a pasted synthetic token. Check redaction, partial-source labels, cache isolation across sites and users, and cache refresh after settings or issue changes.

Finish with a developer opening the incomplete ticket, following an evidence link, asking Rovo for an explanation, editing the missing-info draft, and posting it once. Retrieve that ticket's context via MCP. For the planned hackathon demo, capture the panel, settings and chat, and use the same ticket for a short recorded walkthrough.

**Decisions to settle before connecting live systems** — Select the first Git provider and secret store, decide how Forge will pass verified identity and user-scoped Jira/Confluence access to Express, choose hosting for Express and FastAPI, and agree on cache lifetime and scoring thresholds. Model selection can wait until deterministic results work. These choices do not affect the directory layout.

**Design references** — The supplied *ShipGuard Wireframes* describes the screens and user journeys. The supplied *Codegeist 2026 Technical Build Blueprint* describes the evidence sources, rule checks and demo plan. This scaffold adapts those designs to the requested MERN and Python/FastAPI stack.
