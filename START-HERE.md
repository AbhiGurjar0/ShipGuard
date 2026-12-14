# ShipGuard from scratch

## V1 React panel

The current Jira panel starts in [apps/web/src/main.tsx](apps/web/src/main.tsx). The [Forge manifest](apps/forge/manifest.yml) serves the built files from `apps/forge/static/shipguard`. [client.ts](apps/web/src/client.ts) calls the existing Forge resolvers. Read [Evidence.tsx](apps/web/src/Evidence.tsx) for evidence and the session checklist, [Settings.tsx](apps/web/src/Settings.tsx) for repository settings, and [style.css](apps/web/src/style.css) for the layout.

For a local rehearsal, run these commands from the repository root.

```sh
cd apps/web
npm ci
npm run dev
```

Open the local address Vite prints. The demo switch alternates between complete and incomplete sample tickets. Try the commit details, plan checklist and simulated comment. Only the deployed Jira panel posts real comments.

For a development deployment, build the frontend **before** packaging Forge. The generated output is ignored by Git. From the repository root on this Mac, run the following commands.

```sh
cd apps/web
npm ci
npm run build
cd ../forge
npm ci
npm run typecheck
npm test
/opt/homebrew/bin/forge deploy -e development
```

## Original UI Kit walkthrough

The rest of this guide describes the earlier UI Kit version. Its frontend examples are historical. Use the V1 entry points above for current UI work.

**Start with [manifest.yml](apps/forge/manifest.yml).** Then follow one click from [the React panel](apps/forge/src/frontend/index.tsx) through [the resolver](apps/forge/src/resolvers/index.ts) to [analyzeJiraIssue](apps/forge/src/services/orchestrator.ts#L87). Those four files explain how the pieces connect. You can skip the scoring formulas on your first read.

## 1. What starts this app?

Imagine you are looking at Jira ticket **SHOP-142**. You open ShipGuard to ask what changed, whether anyone has seen this before, and what information the reporter left out.

Forge is Atlassian's platform for building apps that extend products like Jira. Jira already supplies the surrounding page, navigation and ticket. ShipGuard supplies a panel inside that page. Forge also runs backend functions when something happens, such as a button click or an issue update. There is no single server startup function to find here.

The [root README](README.md) describes a proposed architecture. In this checkout the React interface, backend logic, storage calls and agent actions all live in **apps/forge**. There is no apps/web or services/agent directory. The Express files are empty. You can follow the entire current flow without starting Express, MongoDB or Python.

### How to read the manifest

YAML uses indentation to group settings. A dash starts a list item. A `key` gives an item a name that another section can reference. Follow these names like links.

| Section | What to look for |
| --- | --- |
| `app` | Identifies this registered app and selects Node.js 22 for backend functions. |
| `modules.jira:issuePanel` | Adds the ShipGuard panel. `render: native` selects Forge UI Kit. The title and icon are what Jira presents. |
| `resources` | Resolves the panel's `resource: main` to `src/frontend/index.tsx`. |
| `modules.function` | Maps a function key to an exported piece of backend code. For example, `resolvers/index.handler` means open `src/resolvers/index.ts` and find the export named `handler`. |
| `modules.trigger` | Connects Jira issue creation and update events to a backend function. |
| `modules.rovo:agent` | Gives the conversational agent a name, instructions, example questions and available actions. |
| `modules.action` | Defines the input and function for each agent action. Both require an issue key. |
| `modules.rovo:mcp` | Declares investigation as a tool for Model Context Protocol clients. Declaration alone doesn't demonstrate a live connection. |
| `permissions` | Lists requested Jira, Confluence and storage capabilities and allowed external Git API hosts. The code still needs to decide what each caller may see or change. |

Atlassian references for this step include [the manifest](https://developer.atlassian.com/platform/forge/manifest-reference/), [the frontend bridge](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/invoke/) and [Rovo agents](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/).

### Which file runs first?

```text
Open the panel  → frontend/index.tsx → invoke → resolvers/index.ts ───┐
Issue changed   → triggers/issueChanged.ts ────────────────────────────┤
Rovo or MCP     → actions/investigateIncident.ts ──────────────────────┤
Rovo draft      → actions/draftMissingInfoReply.ts ────────────────────┘
                                      ↓
                     services/orchestrator.ts
                          analyzeJiraIssue
                                      ↓
                recent cached report? → return it if allowed
                                      ↓ otherwise
                        read issue + settings
                                      ↓
                    check ticket + pick keywords
                                      ↓
                Git  |  Jira history  |  Confluence
                                      ↓
                 synthesize → save report → return
```

Only the panel goes through the resolver. An issue update can run the analysis even when nobody has the panel open. Settings and posting a comment have their own resolver operations.

## 2. Follow SHOP-142 from the screen to the backend and back

### Step A. React draws the panel

Open [frontend/index.tsx](apps/forge/src/frontend/index.tsx) and **start at the last line**.

```tsx
ForgeReconciler.render(<App />);
```

`App` is a React component, a function describing what to display. The angle brackets inside TypeScript are called JSX, hence the file extension `.tsx`. Ordinary TypeScript files use `.ts`. Components such as Stack, Inline, Text and Button come from `@forge/react`.

Read upward to the `useState` calls. Each pair holds a value and a function that changes it. For example, `analysis` begins as null. Calling `setAnalysis(res)` gives React a report and causes it to draw the screen again. The other values hold settings, loading and posting flags, a comment message and whether the settings window is open.

On the first render, the panel shows a spinner. The `useEffect` with an empty dependency list starts `loadData(false)` after mounting. False means a recent result is acceptable.

```ts
const [res, cfg] = await Promise.all([
  invoke<AnalysisResult>('analyzeIssue', { forceRefresh }),
  invoke<RepoConfig>('getConfig'),
]);
```

- `invoke` from `@forge/bridge` asks Forge to call a named backend operation. The string must match a resolver definition.
- `<AnalysisResult>` tells TypeScript what shape the response should have. It doesn't validate live data.
- `Promise.all` starts both requests together. Once both succeed, the first answer goes into `res` and the second into `cfg`, regardless of which finished first.
- `await` pauses this async function while it waits. The `finally` block clears loading even on failure. There is currently no catch block here to explain a failed request.

### Step B. Where did SHOP-142 come from?

Open [resolvers/index.ts](apps/forge/src/resolvers/index.ts#L12). A resolver is a set of named backend functions exposed to the UI. `resolver.getDefinitions()` exports them together as the handler the manifest points to.

```ts
const issueKey = String(req.payload?.issueKey || req.context?.extension?.issue?.key || '');
```

`payload` is data sent by the panel. `context` describes where the request came from. The initial panel call only sends the refresh flag. The resolver therefore gets SHOP-142 from Jira's issue context. The `?.` operator safely stops if a property is absent. The `||` operator tries the next option if the previous value is empty or otherwise false-like. If the key is missing the resolver throws an error.

The front-end operation is called **analyzeIssue**. Its implementation calls **analyzeJiraIssue(issueKey, forceRefresh)**. This naming difference is easy to miss when searching.

### Step C. The orchestrator coordinates the work

Read [services/orchestrator.ts](apps/forge/src/services/orchestrator.ts#L87) one block at a time. KVS means key-value store. Give it a string key and it can save or retrieve a value.

1. Look up `shipguard:analysis:SHOP-142` unless refresh was forced. If the stored report is less than ten minutes old, return a copy with `cached: true`. The code checks age when reading. It doesn't schedule deletion at ten minutes.
2. Otherwise start `fetchIssueSnapshot` and `getRepoConfig` together. The former calls Jira as the app and reads the summary, description, creation date, labels, components and project. Comments aren't read. Rich descriptions are currently converted to JSON strings, which can include formatting metadata.
3. Read repository settings from `shipguard:repo-config`. This is one key shared across projects in the installation. Defaults include GitHub and 72 hours. An empty owner or repository skips Git. The panel separately requests a masked copy for the settings form.
4. Check the summary and description for missing details. Separately extract up to six distinct keywords from the summary, components and labels. The description isn't used for this keyword list.
5. Start the three evidence lookups together. Each returns an array, a list of results.
6. Give those lists and the checklist to `synthesizeAnalysis`. Save the report under the issue key and return it to the caller.

### Step D. What does each service actually decide?

| File | Input and behavior | Limitation worth remembering |
| --- | --- | --- |
| [triageChecks.ts](apps/forge/src/services/triageChecks.ts) | Masks recognized token formats and uses text patterns to detect a stack trace, reproduction steps, environment and an error code. Creates a question for each missing item. | Matching a phrase doesn't prove the information is useful. Keyword extraction separately reads unmasked fields. |
| [gitContext.ts](apps/forge/src/services/gitContext.ts) | Retrieves up to five candidate commits for scoring. GitHub also gets file details. Scores time proximity, risky files and keyword hits, then sorts by descending risk. | GitHub sets a lower time bound only. Bitbucket fetches recent commits without file paths or a date filter. Later commits can appear as zero hours before the issue. |
| [jiraHistory.ts](apps/forge/src/services/jiraHistory.ts) | Attempts a Jira Query Language search for up to five Done issues in the same project, excluding this one. Computes keyword overlap with summaries. | The query uses bare quoted terms. Validate it in Jira. The code keeps update order even after calculating overlap. |
| [confluenceDocs.ts](apps/forge/src/services/confluenceDocs.ts) | Uses Confluence Query Language to search titles and text. Maps up to four pages to titles, links, short excerpts and scores based on position. | It doesn't read full procedures or verify that a page is a runbook. |
| [synthesizer.ts](apps/forge/src/services/synthesizer.ts) | Uses the first item in each list to build a hypothesis, confidence score, verdict and suggested next steps. | Fixed rules produce the report. A suspected change is a lead to investigate. |

Several failed provider calls return empty arrays, just like a successful search with no matches. Other errors, such as a thrown Git network error, can reject the entire group. This is why a blank section needs investigation before drawing conclusions.

### Step E. Work through the numbers yourself

Suppose SHOP-142 has summary **Checkout fails** and plain description **HTTP 500 in production**. Assume no labels or components. Imagine a GitHub commit six hours earlier touching only `billing/checkout.ts`, with no matching past issue or page. This is a teaching example.

| Calculation | Result |
| --- | --- |
| Completeness | Environment +20 and error code +15. Missing stack trace (+35) and reproduction steps (+30). Total **35/100**. |
| Commit risk | Within 12 hours +35, one risky file +20, keyword checkout +10. Total **65/100**. |
| Confidence | Start at 20 and add round(65 × 0.45). Total **49**. A past issue adds 20, a page adds 10, completeness of at least 60 adds 15. Maximum 98. |
| Verdict | **BLOCK** because completeness is below 40 and commit risk reaches 65. Either condition alone is enough. |

The other time bonuses are 20 through 48 hours and 10 through 96 hours. File points stop at 40, keyword points at 25. If BLOCK doesn't apply, risk of at least 35 or completeness below 75 gives WARN. Otherwise the verdict is SHIP.

**BLOCK is a label on a report.** No deployment is stopped. Confidence is a rule-based score displayed as a percentage. It doesn't measure the probability that this commit caused the bug.

### Step F. Follow the response home

[types.ts](apps/forge/src/types.ts) is the dictionary for the whole app. An interface lists the fields an object should contain. `RepoConfig` holds settings and `IssueSnapshot` holds Jira input. `TriageChecklist`, `CommitSignal`, `PastIncident` and `RunbookMatch` describe the intermediate results. `VerdictLevel` limits verdicts to three strings. `AnalysisResult` brings the output together.

The report travels back through the resolver to `setAnalysis(res)`. React now displays the verdict, confidence, completeness, likely cause, commits, past bugs, page titles and missing items. The `.map(...)` calls create one UI element per list item. The report already includes `fixPlan`, `cached` and `analyzedAt`, but the panel doesn't display them yet.

## 3. What happens when you click something?

| Action | Code path | Effect |
| --- | --- | --- |
| Re-run analysis | `loadData(true)` → `analyzeIssue` → `analyzeJiraIssue` | Skips the cache read and saves a fresh result. |
| Settings | `setSettingsOpen(true)` → [SettingsModal.tsx](apps/forge/src/frontend/SettingsModal.tsx) | Opens a local form. Its props are inputs from the parent component, including functions to save and close. |
| Save | `handleSubmit` → `handleSaveConfig` → `saveConfig` → `saveRepoConfig` | Splits comma-separated folders, trims settings, saves to KVS and refreshes the current ticket. Lookback hours are preserved without a visible field. |
| Post questions to ticket | `handlePostQuestions` → `postClarification` → `postClarificationComment` | Sends the current questions as one Jira comment using the app identity. This writes to Jira immediately. There is no editable preview. |

The settings resolver returns dots in place of the stored token. Blank or unchanged masked input keeps the old token. There is no clear-token operation. Masking the response only affects what the UI receives. The backend currently saves the token in the ordinary settings object.

## 4. What happens without the panel?

### Jira events

[triggers/issueChanged.ts](apps/forge/src/triggers/issueChanged.ts) receives issue-created and issue-updated events. It extracts the key, returns early if absent, and calls `analyzeJiraIssue(key, true)`. This refreshes storage. An open panel has no subscription that automatically redraws it. The manifest has no bug-only filter. There is also an `onIssueEvent` function in the resolver file, but the manifest points to the trigger file.

### Rovo and MCP

An agent has instructions and tools. Here the instructions live in the manifest. A tool is code the agent can call with a structured input such as `{ "issueKey": "SHOP-142" }`.

1. Ask **“Why might SHOP-142 have broken?”** The prompt tells Rovo to call `investigate-incident`. Follow that key to `rovo-investigate`, then [actions/investigateIncident.ts](apps/forge/src/actions/investigateIncident.ts). The handler checks the key, requests analysis with cache allowed and returns selected fields for Rovo to explain. It includes the fix plan, but omits some evidence links.
2. Ask **“Draft a reply for SHOP-142 requesting missing details.”** The second action maps to `rovo-draft-repro` and [actions/draftMissingInfoReply.ts](apps/forge/src/actions/draftMissingInfoReply.ts). It formats the missing questions or says the checklist is complete. Neither action posts a Jira comment.
3. MCP exposes only the investigation action in this manifest. It reuses the same handler.

To change how Rovo talks, edit the prompt. To change what it receives, edit the action. To change the score for everyone, edit the shared service and its tests.

## 5. Remaining files and how to try it

Paths in this table are under [apps/forge](apps/forge/).

| File | Purpose |
| --- | --- |
| [package.json](apps/forge/package.json) | Lists libraries and commands. React draws the interface, bridge calls the backend, resolver receives calls, api talks to Atlassian, kvs persists data and Vitest runs tests. There is no dev script. |
| package-lock.json | Records resolved dependency versions for repeatable installation. Generated by npm. |
| [tsconfig.json](apps/forge/tsconfig.json) | Configures TypeScript, strict checking and JSX for source and tests. |
| .gitignore, .env.example, .gitkeep | Exclude local files from Git, reserve an empty example settings file, and keep directories tracked, respectively. None starts the app. |
| [triageChecks.test.ts](apps/forge/tests/triageChecks.test.ts) | Examples of masking, completeness and keyword selection. A good first test to read. |
| [gitContext.test.ts](apps/forge/tests/gitContext.test.ts) | Scores a recent change in a risky folder. |
| [synthesizer.test.ts](apps/forge/tests/synthesizer.test.ts) | Checks a BLOCK result. |
| [actions.test.ts](apps/forge/tests/actions.test.ts) | Replaces the real orchestrator with a fixed response, called a mock, and checks the two action outputs. No live Jira calls. |

From the repository root, with dependencies already installed, run these local checks.

```sh
cd apps/forge
npm run typecheck
npm test
npm test -- tests/triageChecks.test.ts
```

On a fresh checkout run `npm ci` in apps/forge first. Type checking checks the shapes of values without running the application. Tests execute example inputs and compare actual results with expectations.

**On this Mac**, plain `forge` resolves to Foundry. Use the Atlassian executable explicitly. The installed Atlassian CLI warns about local Node 26. Use Node 22 to match the app runtime.

```sh
type -a forge
node -v
/opt/homebrew/bin/forge lint
```

Lint reported two warnings in this checkout. Update the deprecated backend fetch entries and address the required `app.rovo` field for MCP before **5 January 2027**, the deadline reported by the CLI.

For a live exercise, use a development site and the existing registered app only if you have access. Check the [Atlassian Jira getting started guide](https://developer.atlassian.com/platform/forge/getting-started-apps-in-jira/) for setup. The following commands change the development environment. Skip installation if the app is already installed there with the needed permissions.

```sh
/opt/homebrew/bin/forge whoami
/opt/homebrew/bin/forge deploy -e development
/opt/homebrew/bin/forge install -e development
/opt/homebrew/bin/forge tunnel -e development
```

Open a synthetic Jira ticket on that site. Find ShipGuard in the issue's apps, open the panel, and try Re-run. Compare the result with Rovo for the same key. Leave the Post button alone unless you intend to create a comment. To follow the flow, temporarily log only the operation name, refresh flag and cache-hit flag in the resolver and orchestrator. Avoid logging ticket bodies, settings or tokens.

## 6. What is in apps/api?

All entries below are placeholders. These are the intended responsibilities inferred from the [README](README.md) and filenames. No Forge code calls them today.

| Path under apps/api | Planned job |
| --- | --- |
| package.json, tsconfig.json, .env.example | Package scripts, TypeScript configuration and example environment settings. The JSON files contain empty objects. |
| src/server.ts, src/config.ts, src/db/mongo.ts | Start Express, load configuration and connect to MongoDB. |
| src/middleware/authorizeRequest.ts | Check the caller and what they may access before a request runs. |
| src/routes/analysis.ts, comments.ts, settings.ts | Receive HTTP requests for analysis, comments and settings. |
| src/services/analyzeIssue.ts, postClarification.ts, projectSettings.ts | Coordinate an investigation, post an approved reply and manage project settings. |
| src/models/AnalysisResult.ts, CommentRequest.ts, ProjectSettings.ts | Define stored reports, comment requests and project settings. |
| src/integrations/atlassian/jira.ts, confluence.ts | Read issues, post comments and search pages. |
| src/integrations/git/github.ts, bitbucket.ts | Fetch commits and changed files from each provider. |
| src/integrations/agent/client.ts | Call the proposed Python analysis service. |
| tests/analysis.test.ts | Future API test. It currently contains no assertions. |

## 7. What to build next

**First exercise, about one screen of code.** In frontend/index.tsx, put this inside the main Stack just above the Suspect Commits section. It uses existing imports and report data. No backend change is needed.

```tsx
<Stack space="space.050">
  <Heading as="h4">Suggested next steps</Heading>
  <Text>{analysis.cached ? 'Saved report' : 'Fresh report'} · {analysis.analyzedAt}</Text>
  {analysis.fixPlan.length === 0
    ? <Text>No suggested steps.</Text>
    : analysis.fixPlan.map((step) => <Text key={step}>{step}</Text>)}
</Stack>
```

Run the checks. On a development ticket, compare the steps to the investigation action. Re-run should give a fresh report. Reopening within ten minutes without an intervening update should show a saved report.

### Recommended order for a Jira-first release

1. **Make the shared evidence reliable.** Add a synthetic SHOP-142 fixture. Test the cache, refresh, unavailable sources and issue updates with mocked clients. Validate JQL using field expressions such as `text ~ "checkout"`. Bound both Git providers to the period ending at issue creation. Parse Jira rich text into readable text and mask sensitive inputs before building search terms.
2. **Set boundaries before using real private data.** Check caller access for issue reads, cached evidence, comments and settings. Restrict repository changes to authorized maintainers, store tokens separately as secrets, and scope settings by project. Include configuration changes in cache invalidation. These checks matter because the current backend calls Jira as the app and accepts issue keys from callers.
3. **Web work.** Keep UI Kit for the next iteration. Add evidence links, separate unavailable sources from empty results, and provide a working Retry button on initial failure. The current error screen mentions a button that only appears after success. Add an editable question preview and show posting failures as errors.
4. **Agent work.** Return evidence links and source statuses in investigateIncident.ts. Ask Rovo to cite each lead, explain uncertainty and avoid blaming a commit without evidence. Test missing keys, incomplete tickets, complete tickets and provider outages. Verify drafting creates zero comments.
5. **Check the whole journey.** On a test project compare panel and Rovo results for the same report, update the ticket, verify the refreshed checklist, then explicitly approve one test comment and check that exactly one appears.

### If the planned MERN and Python stack is a project requirement

Keep one analysis implementation as you migrate. Start with one shared example request and response based on AnalysisResult. Define what happens when a source fails. Then move one working journey at a time.

- **Web inside Jira** — Build apps/web as React Custom UI if you need custom HTML and styling. Start with the fixture, then reuse the existing bridge operation names. Change the manifest's resource to the built frontend and switch away from native rendering when the replacement works. A standalone website also needs sign-in, site selection and issue navigation.
- **Python agent** — Start with a pure function that accepts sanitized evidence and returns the same verdict, reasons and questions as the TypeScript fixture. Test it before adding FastAPI. Rovo can remain the chat interface.
- **Express and MongoDB** — Add authenticated requests, project mappings and versioned results. Connect the Forge orchestrator to that backend so panel, events and actions still share one path. Once the new path passes the same tests, retire duplicated scoring.

For a first working Jira demo, the existing panel and Rovo actions give you two ways to use the same analysis today. Start by making one report understandable and consistent across both.
