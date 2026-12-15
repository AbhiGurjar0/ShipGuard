# ShipGuard · A plan to compete at Codegeist 2026

## Five steps to build ShipGuard

| Step | Deliverable | How to tell it works |
| --- | --- | --- |
| **1 · Release evidence** | **Implemented locally.** Read the failure time and a linked Jira release record, match the build, classify the changes and adjust the report. | A complete record can set a lead aside. A partial list, conflict or access failure keeps the uncertainty visible. |
| **2 · Interactive Jira investigation** | **Implemented locally.** Timeline, reviewed incident edits, private saved checks, answer history and targeted reporter questions. | Reopen a bug and see which personal checks need repeating. Teammates see the Jira facts according to their permissions. |
| **3 · Regression verification** | **Implemented locally.** Editable test brief, working checkout example, manual results and read-only GitHub check, deployment and comparison imports. | Reproduce the failure across builds while the control passes. Live GitHub and Jira still require a configured installation. |
| **4 · Agent handoff and access controls** | **Implemented locally.** Rovo and MCP test briefs, project admin settings, public Git, runbook search status and reviewed comments with retry protection. | An authorized editor receives the relevant test. Restricted evidence stays private. An approved comment posts once. |
| 5 · Release and evaluation | Exercise both incidents on a clean site, measure developer outcomes and complete the installation, video and submission checks. | An independent tester can repeat the workflow from the submitted instructions. |

### Try Step 4 now

1. Run `npm --prefix apps/web run dev` and open the local URL. Choose **Release demo → Complete list → Regression test → Run checkout example**. Expand **Review handoff**. The draft names the test source and outcome. It leaves out private notes, runbook text and evidence links.
2. Edit the wording, choose **Review final text**, then **Cancel**. Repeat and choose **Simulate post**. The local demo sends nothing. The same review flow is available for a missing detail under **Ticket details**.
3. On an updated Forge installation, a project administrator can open **Settings**, test a public GitHub or Bitbucket repository and save it for this project. Re-enter each project's mapping after upgrading. ShipGuard ignores the previous global settings. On the first authorized settings request it copies any old token into a retired Forge secret, checks the copy and removes the old record. Revoke obsolete credentials at the Git provider.
4. For the editor demo, follow [MCP.md](MCP.md). Put the example fields there in the **Jira description** so authorized teammates can use them. Rovo and MCP read shared issue fields. Your saved test brief and check answers stay personal. A proposed brief is a suggestion and does not prove any tests ran.
5. In Jira, **Post to** names the issue receiving the comment under your account. If the response is lost, use **Retry same approval**. ShipGuard checks its saved result or the latest 50 comments for the original marker and author. If it still cannot confirm, inspect Jira before starting a new draft. A different request ID can create a separate comment.

**Verification boundary.** Local tests simulate Jira, Confluence, Git and Forge storage. The updated app still needs a live two-account check, an authenticated agent call and a disposable Jira comment test in Step 5. The demo cannot verify site permissions. Redaction covers common credential formats. Keep sensitive data out of shared fields.

### Try Step 3 now

Run `npm --prefix apps/web run dev` from the repository root. Choose **Release demo → Complete list → Regression test → Run checkout example**. No external account is required. Expand **Inspect results** to see the response from each case. Choose **Later build** to try 182. Choose **Conflict** to see ShipGuard wait for the build discrepancy to be resolved.

The [checkout example](examples/checkout/checkout.ts) runs in isolation with synthetic data. Each call starts with a new account session and one book. Older saved carts store the item under `sku`. Fresh carts use `productId`. The faulty conversion reads only the newer field. All four versions run the very same check for the correct status and item.

| Local synthetic check | 180 · original | 181 · conversion change | 182 · login change | 183 · corrected |
| --- | --- | --- | --- | --- |
| Restore a saved cart | 200 · book | 500 · CART_ITEM_MISSING | 500 · CART_ITEM_MISSING | 200 · book |
| Open a fresh cart | 200 · book | 200 · book | 200 · book | 200 · book |

These are actual local results from the example. They say nothing about production traffic. Run `npm --prefix apps/forge test -- tests/regression.test.ts tests/experiments.test.ts` to repeat the automated checks. The UI shows three versions at a time. **Reset release demo** restores the original brief for the current scenario.

### Bring your own bug

1. Open **Prepare or edit test brief**. The panel can prefill fields from lines labeled `Action:`, `Condition:`, `Expected:` and `Actual:` in the Jira description. Review them. State what to keep constant and one alternative condition. For example, export the same invoice with an accented surname and a plain surname.
2. Specify the test ID, test revision, test environment, exact failure signature and three different build IDs. The test environment can be an isolated test system even when the reported incident was in production. Save the private brief.
3. Under **Record test result**, select the build, scenario or control, outcome and a clean HTTPS link. Use **Matching failure** only for the stated symptom. These entries remain labeled as developer reports. ShipGuard does not open or verify their links automatically.
4. Results are separate for each evidence source. All six cells are required for a successful comparison. A failed control weakens the hypothesis. Conflicting runs are inconsistent. A different signature cannot confirm the expected failure.
5. Changing and saving any part of the brief resets its manual results. Forge stores the private brief and up to 60 observations for 90 days after saving, scoped to the user, issue revision, release evidence and repository. A changed issue or release revision starts a fresh comparison. Local demo data stays in the browser. Use synthetic values in the demo and keep secrets out of all fields and links.

### Connect GitHub for Step 3

The new importer reads **public GitHub evidence only**. It does not send the installation's stored Git token. It does not create check runs or deploy code. The GitHub paths were exercised with simulated API responses.

1. On a development installation, select GitHub in **Repository settings**. Enter the repository owner and name. Use the three full, lowercase, 40-character commit IDs for last good, affected and proposed fix. Confirm independently which commit corresponds to each build. These mappings are supplied by the developer.
2. Your trusted CI app must publish two [GitHub check runs](https://docs.github.com/en/rest/checks/runs#list-check-runs-for-a-git-reference) on each commit. For test ID `restore`, the names must be exactly `ShipGuard / restore / scenario` and `ShipGuard / restore / control`. Use the same test code and environment for both cases across the three commits. Ordinary pipeline status alone cannot verify the result.
3. Set the Forge environment variable `SHIPGUARD_CHECK_APP_ID` to that producer's numeric GitHub App ID in the environment you deploy. Choose a producer whose check output you control. A missing value leaves checks unverified. Repository comparisons and deployment reads still work.
4. The app must put a single JSON object in each check run's `output.summary`. An example for the matching failure follows. Set the GitHub conclusion to `failure` for this result.

```json
{"testId":"restore","case":"scenario","revision":"v1","environment":"test","assertion":"behavior","outcome":"failure","signature":"CART_ITEM_MISSING"}
```

For a passing check, use `"outcome":"pass"`, omit the signature and set the GitHub conclusion to `success`. For the control use `"case":"control"`. The test ID, environment, revision and expected failure signature must match the saved brief. Setup failures, cancelled jobs and missing assertion data cannot confirm a regression.

5. Select **Import GitHub evidence**. After this opt-in, refreshing the unchanged report in the open panel also refreshes checks. Editing the plan clears imported results. Follow **Inspect results** to review individual check runs.
6. Expand **Changes since last good build** for the [pinned Git comparison](https://docs.github.com/en/rest/commits/commits#compare-two-commits). The importer checks up to three pages of 100 commits and two pages of 100 check runs per version. It withholds a check verdict for incomplete job pages. Comparison completeness describes Git history only.
7. The [deployment lookup](https://docs.github.com/en/rest/deployments/deployments#list-deployments) requires service and environment from the incident and the affected SHA from the brief. For service `checkout` in production, use deployment task `deploy:checkout` and environment `production`. The importer reads [status events](https://docs.github.com/en/rest/deployments/statuses#list-deployment-statuses) for up to three matching deployments. A request without a success event cannot show successful completion. Missing records, partial rollouts and a successful deployment alone cannot establish which build served the customer.

The importer has a shared eight-second time budget. Rate limits or outages can leave gaps. Keep using Jira release records and private observations when that happens. No evidence source automatically approves a release.

### Try Step 2 now

Start the local web app with `npm --prefix apps/web run dev`. Open the printed address, choose **Release demo → Complete list**, then try this walkthrough.

1. Expand builds 181 and 182 to see their recorded changes. Switch between UTC and local time. Open **How we decided** to see the scoring breakdown.
2. In **Investigation plan**, answer the deployment question. The next check asks separately about the failing behavior. Try **Not sure**, **Undo** and **Other checks**. Reload to verify that your answers and history persist.
3. Choose **Correct details**. Change the first failure to `2026-12-16T09:25:00Z` and the affected build to `182`. Preview and save the sample. Login refresh is now a possibility. Look for **Needs recheck** on the previous cart answer. A second run with unchanged evidence should have no change notice.
4. In the **Conflict** scenario, choose **Review question**. The draft asks for the time and build. An edited draft survives a refresh of the same issue, and changed evidence prompts a new review. **Reset release demo** clears saved answers for this sample issue and the current scenario's incident edit.

**What gets saved** — The local demonstration uses browser storage. In Jira, **Save to Jira** edits the shared incident block in the issue description as the signed-in user. Existing blocks should be in a separate code block or plain paragraphs. Edit mixed or heavily formatted blocks directly in Jira. The server checks the issue revision immediately before updating. Jira edits made between the read and write could still race. The release issue itself stays unchanged. Comments require a separate explicit post.

Private check history keeps the latest 100 answer events per viewer and issue in Forge storage. Only checks available in the current report are shown. A changed revision requires a new answer. Choosing **Undo** clears the current answer and keeps a history entry. Live Jira installation, permissions and storage still need verification on a test site. Reporter comments are not automatically ingested. Update the Jira description and re-run after a reply.

### Step 1 release scenarios

Run `npm --prefix apps/web run dev` from the repository root with dependencies installed. Open the address Vite prints and select **Release demo**. This uses synthetic inputs and the same release rules as Forge. It makes no Jira writes.

- **Partial list** keeps login refresh unresolved.
- **Complete list** sets it aside for build 181 and points to cart restore.
- **Conflict** reports that 09:25 and build 181 disagree.
- **Later build** shows both changes in 182.

For a development Jira installation, use the two blocks in [section 5](#5-how-shipguard-should-decide) and the first four actions in [section 13](#13-the-judge-walkthrough). Save the descriptions in Jira and press **Re-run analysis**. To connect a candidate to a Git result, append a third field with the actual full SHA, for example `candidate=cart-restore|Restore cart at checkout|FULL_SHA`. Replace `FULL_SHA` with the real 40- or 64-character hex value. Only matching commits in the current Git search are affected. A missing SHA leaves Git results unchanged.

The [decision logic](apps/forge/src/services/investigation.ts), [record parser](apps/forge/src/services/releaseRecord.ts), [panel result](apps/web/src/ReleaseDecision.tsx) and [tests](apps/forge/tests/investigation.test.ts) are implemented. Run `npm --prefix apps/forge test` to check them. The original design below describes the full target. Its first-hour example is now a learning exercise. Keep the existing tests when following along. Step 3 adds deployment event lookup. Live installation testing remains outstanding.

## Product goal

**Build the moment when ShipGuard changes its mind.** A developer opens a Jira bug. A login change looks guilty. Then a release record shows that the change reached customers ten minutes after checkout first failed. ShipGuard explains why the developer can set it aside, suggests a test for the remaining lead and brings the result back to Jira for review.

**The question to put on screen** is *“Was this code even running when the customer saw the error?”*

That is the feature I would build next. Then I would show the **same test passing on the last good build, failing on the affected build, and passing on a proposed fix**. The first moment saves someone from investigating the wrong change. The second gives the team a reason to trust the fix. Together they give ShipGuard a much stronger story than another score.

This is a roadmap, dated **15 December 2026**. I chose **Apps for Software Teams** because the [project brief](README.md) names Codegeist 2026 and the current product lives in a developer's Jira workflow. The examples below are synthetic. The build plan is ambitious. No combination of features guarantees a prize.

| If you have… | Start here |
| --- | --- |
| 5 minutes | [Watch the proposed investigation unfold](#1-the-investigation) and [pick the scope](#2-what-to-build) |
| An hour to start coding | [Find the live code](#3-where-the-code-lives) and [write the first test](#4-the-first-hour) |
| A team ready to build | [Implement the decision](#5-how-shipguard-should-decide), [design the panel](#6-the-jira-experience), [verify the fix](#7-prove-the-fix) and [connect the agent](#8-rovo-and-the-editor) |
| A build ready for other people | [Make it safe to share](#9-before-sharing), [test it](#10-how-to-know-it-works) and [measure its value](#11-how-to-prove-impact) |
| A deadline approaching | [Daily plan](#12-the-build-schedule) · [Judge walkthrough](#13-the-judge-walkthrough) · [Video and submission](#14-the-submission) |
| Time after the competition | [Longer-term product](#15-where-to-take-it-next) |

**A few words used throughout this guide** — A *lead* is a possible explanation worth checking. *Triage* means deciding what needs attention first. A *runbook* is a team's written troubleshooting guide. *Forge* runs ShipGuard inside Atlassian products. *Rovo* lets people ask questions in chat. *MCP* lets another assistant, such as the one in a code editor, request information from ShipGuard.

## 1. The investigation

Imagine you are the engineer responsible for checkout today. A customer signs in, opens a saved cart and gets a server error. A teammate is about to undo a login change. You have a few minutes to decide what to investigate first.

### One incident, two plausible changes

All times below are UTC on the same day. A **commit** is a saved code change. A **build** is a particular version of the app. A **deployment** puts a build into an environment such as production, where customers use it. These are three separate events.

| Time | What happened | What it tells us |
| --- | --- | --- |
| 08:00 | Build 180 works with the saved cart. | We have a working version for comparison. |
| 08:12 | Change **B** restores saved carts at checkout. | Its small change to one file looks ordinary. |
| 08:50 | Build 181 starts serving all checkout traffic in production. It contains B. | We need a release record to establish this fact. |
| 09:00 | Change **A** refreshes login sessions. It touches two sensitive files. | It exists in Git. Its release time is still a separate question. |
| 09:12 | The first recorded checkout failure occurs on build 181. | This is the time we need to explain. |
| 09:22 | Build 182, containing A and B, replaces 181. This is A's first release here. | A arrived ten minutes after the observed failure. |
| 09:30 | Someone creates the Jira bug. | Both commits and both deployments predate the ticket. |

### What the developer should see

1. **Before the release record arrives** — “A matches the ticket best. We don't know whether it was live. Which changes were in the reported build 181 at 09:12?” Provide a button to link the release record. This example assumes Git results. Section 13 includes a Jira-only replay.
2. **After the record arrives** — “Build 181 served the request. The release record places A in 182. Set A aside for this failure. Check B, which restored saved carts.” Show the times and a link to their source. Keep A visible under **Set aside**.
3. **After looking at a previous Jira bug** — “The earlier case also involved a saved cart. Try a saved cart and a new cart with the same account.” Quote or link the relevant detail only when the earlier issue actually says it. This is a proposed test.
4. **After testing** — “The saved-cart check passed on 180, failed on 181 with the reported error, and passed on 183. The new-cart check passed on all three.” Display the individual test links if those results exist.
5. **At handoff** — A second engineer opens the issue and sees what was checked, what changed, and what is still unknown. The team can review a short update before posting it.

**The surprise to demonstrate live** — correct the first failure to 09:25 and the affected build to 182. A must return to the list of possibilities. If you only change the time and leave build 181, ShipGuard must flag the conflict. The app has to earn its conclusion on every run.

We have only narrowed the cause of the first observed failure. A could affect later failures. B could be innocent too. A database setting, an earlier defect or an outside service could explain the symptoms. A passing test covers the behavior it exercised.

## 2. What to build

### Why focus here

Atlassian already offers [incident investigation](https://support.atlassian.com/jira-service-management-cloud/docs/what-is-incident-investigation/) and [Incident Command Center investigations](https://support.atlassian.com/jira-service-management-cloud/docs/run-an-investigation-in-incident-command-center/) that bring together changes, history and possible causes. “AI reads a ticket and suggests a cause” is a weak pitch in that field.

ShipGuard can serve **the developer assigned an ordinary Jira bug**, before anyone declares a major incident. Make it exceptionally easy to challenge a lead, see exactly which fact changed the answer, and carry a specific regression test into the editor. A *regression* means something that used to work broke after a change. That end-to-end workflow is the distinction to demonstrate. Avoid claiming nobody else does it.

| Priority | Build | Problem it solves | Proof to show |
| --- | --- | --- | --- |
| **P0** | A version timeline with links and a reason for each decision | The ticket was filed late, so commit time points at the wrong change. | A moves out of the active plan. Correcting the time and build brings it back. |
| **P0** | One adaptive investigation plan for Jira, Rovo and MCP | A checked box currently changes a hint and disappears on refresh. | Reload the issue. The updated next check and its source survive. |
| **P0** | Honest partial results, caller permissions and repeatable installation | A judge may have no repository token, prior issues or connected Confluence space. | A fresh user gets value with two Jira issues and no external account. |
| **P0** | A real, repeatable test and a reviewed handoff | “Look at this commit” leaves the developer to design the next experiment. | Show a real failure for the saved cart, a passing control and links to the runs. Start with manual evidence. |
| **P1** | Import build or test evidence from GitHub automatically | Copying a result from another tab is slow and can introduce mistakes. | Re-run fetches evidence for exact versions. A failed unrelated job cannot mark the bug reproduced. |
| **P1** | Read a reporter's reply and ask one better question | Repeated requests for details frustrate reporters. | The next question changes when a reply supplies the missing fact. |
| **Later** | Cross-service impact, verified prior fixes and prevention | Teams rediscover old failures and do not carry checks forward. | A new incident reuses a reviewed test with the original source. |

**P0** means protect this work when time is tight. **P1** means build it once the main journey works. If only one ambitious addition fits after the timeline, choose the real regression demonstration. If you can automate one integration, choose test results for pinned builds.

### How this maps to judging

The [official judging criteria](https://codegeist2026.devpost.com/) give each row below 20%. The [rules, section 6](https://codegeist2026.devpost.com/rules) describe an initial viability check and the tie-breaking order, starting with implementation. A working installation deserves time on day one.

| Criterion | What the judge can personally verify |
| --- | --- |
| Technological implementation | Change the input on a fresh ticket, get a different decision, then remove a source and see a safe fallback. |
| Design | Understand the next action on the first screen, open its evidence, correct a mistake and resume after a refresh. |
| Potential impact | See how often developers chose the right next check and how long it took in a small comparison. |
| Innovation | Watch evidence overturn a plausible lead and turn the remaining question into a repeatable test. |
| Presentation | Follow one customer failure from Jira to a test result without needing a tour of the codebase. |

Keep the working React and Forge stack. A new database, a separate website, a Python rewrite, another chatbot or an automated rollback would consume time without improving this demonstration. Let a human own release decisions.

## 3. Where the code lives

I inspected revision `5eb5ccd`. Forge type checking, all **26 tests in 7 files**, and a production-mode web build passed locally. These checks cover the current code. They do not verify a live installation, a real GitHub deployment, an external MCP call or the proposed features.

The [README](README.md) describes an earlier architecture. The top of [START-HERE.md](START-HERE.md) describes the current panel. Follow the [manifest](apps/forge/manifest.yml) when the two disagree. A manifest is the file that tells Atlassian what to load.

```text
Jira issue → React panel → Forge bridge → resolver → orchestrator
                                                       │
                              ┌────────────────────────┼────────────────┐
                              ↓                        ↓                ↓
                        Git changes              Jira history     Confluence
                              └────────────────────────┼────────────────┘
                                                       ↓
                                           evidence and decision
                                                       ↓
                                  Jira panel · Rovo · editor via MCP
```

The **bridge** lets the page request work from Forge. The **resolver** receives the request. The **orchestrator** gathers the evidence. The **synthesizer** decides what to show. Rovo and the editor have their own entry points into the backend. Today the interfaces still make some decisions separately.

| Start in this file | What works today | What needs to change |
| --- | --- | --- |
| [Web client](apps/web/src/client.ts) and [main screen](apps/web/src/main.tsx) | Live bridge calls inside Jira, local sample mode, reload, editable questions and a deliberate post button | Show one next check and a change summary. Keep edits intact during refresh. |
| [Plan](apps/web/src/Plan.tsx) and [repository summary](apps/web/src/Repository.tsx) | Yes, No and Not sure give follow-up hints. Each component can independently pick a commit. | Render a common decision from Forge. Replace answers stored by list position. |
| [Evidence](apps/web/src/Evidence.tsx) and [settings](apps/web/src/Settings.tsx) | Links, repository test, credential removal and Git status messages | Add source-specific gaps, release details and project-level settings. |
| [Resolvers](apps/forge/src/resolvers/index.ts) and [orchestrator](apps/forge/src/services/orchestrator.ts) | Issue reads, settings, parallel searches, stored reports and comments | Check who is asking, fetch the release source and avoid sharing private reports. |
| [Git](apps/forge/src/services/gitContext.ts) | By default, checks the 72 hours before ticket creation. GitHub inspects up to five commits. Bitbucket samples a page without changed files. | Read versions named by a release record even when the default sample misses them. Show coverage. |
| [Jira history](apps/forge/src/services/jiraHistory.ts) and [Confluence](apps/forge/src/services/confluenceDocs.ts) | Ranks resolved tickets, extracts labeled resolution notes and ranks pages | Explain matches. A failed page search currently looks like zero matches. A page title cannot establish a recovery procedure. |
| [Triage](apps/forge/src/services/triageChecks.ts), [synthesis](apps/forge/src/services/synthesizer.ts) and [types](apps/forge/src/types.ts) | Four completeness checks, separate evidence points and a rule-based verdict | Decide which changes could apply **before** scoring and generating next steps. |
| [Rovo investigation](apps/forge/src/actions/investigateIncident.ts), [draft](apps/forge/src/actions/draftMissingInfoReply.ts) and [MCP](apps/forge/src/actions/mcpInvestigate.ts) | Investigation, question drafts and a read-only tool for external assistants | Return the same permitted facts and reasons. Keep drafting and investigation free of Jira writes. |

The current UI is in `apps/web/src`. [Vite](apps/web/vite.config.ts) builds it into `apps/forge/static/shipguard`. The older `apps/forge/src/frontend` is not the panel served by this manifest. The [API package](apps/api/package.json) is a placeholder. You can build the plan inside the current two working apps.

## 4. The first hour

### Minutes 0–15 · See the existing flow

Run these commands from the repository root. Use Node 22 to match the declared Forge runtime. On a fresh checkout run the two install commands first. If dependencies are already installed you can begin with the checks.

```sh
npm --prefix apps/forge ci
npm --prefix apps/web ci
npm --prefix apps/forge run typecheck
npm --prefix apps/forge test
npm --prefix apps/web run dev
```

Open the address printed by Vite. Switch to the incomplete example, click **Yes** in the plan, then re-run. Notice how the answer disappears. Open **Review questions** and try the simulated post. Stop the local server with Ctrl+C when done.

The [local sample](apps/web/src/demo.ts) switches between two prepared reports. The incomplete one has a commit and 90 evidence points. The complete one has no commit and 60 points. That switch changes two things at once. You cannot use it to prove that adding information changed a real analysis. Local posting is simulated.

### Minutes 15–35 · Make the problem repeatable

Create a proposed test file `apps/forge/tests/investigation.test.ts` beside the [existing synthesis tests](apps/forge/tests/synthesizer.test.ts). A **fixture** is a small set of invented inputs you reuse in tests. Start with these values.

| Input | Exact value for the first test |
| --- | --- |
| Ticket | `Checkout fails after login` with description `HTTP 500 in production`, no labels or components |
| Created | `2026-12-16T09:30:00Z` |
| A | 09:00 UTC, `Refresh checkout after login`, files `src/auth/session.ts` and `src/auth/refresh.ts` |
| B | 08:12 UTC, `Restore cart at checkout`, file `src/cart/restore.ts` |
| Search | Use the default risky folders and `extractKeywords` on the summary. It returns `checkout` and `login`. |

I ran those inputs through the current scoring functions locally. A gets **95** risk points from 35 for time, 40 for two sensitive paths and 20 for two keywords. B gets **45** from 35 for time and 10 for one keyword. The ticket gets **35/100** for environment and error code. Neither commit score tells us what was running.

For a useful second check, give the top past ticket and top runbook relevance scores of 100 each. The existing evidence total is **98** with A, or **78** if only B contributes. That drop is reasonable. We removed a strong-looking text match and learned something important. Evidence points are a ranking aid. They are never the probability of a cause.

Here is a starting test you can copy into the new file. It uses today's functions. The letters stand in for full commit IDs in this local test.

```ts
import { expect, it } from 'vitest'
import { scoreCommit } from '../src/services/gitContext'
import { extractKeywords, runTriageChecks } from '../src/services/triageChecks'

it('shows why the login change looks convincing before we check releases', () => {
  const title = 'Checkout fails after login'
  const created = '2026-12-16T09:30:00Z'
  const keywords = extractKeywords(title)
  const score = (sha: string, time: string, message: string, files: string[]) =>
    scoreCommit({
      sha, message, files, author: 'Example', url: '',
      committedAt: '2026-12-16T' + time + ':00Z'
    }, created, [], keywords).riskScore

  expect(score('A', '09:00', 'Refresh checkout after login',
    ['src/auth/session.ts', 'src/auth/refresh.ts'])).toBe(95)
  expect(score('B', '08:12', 'Restore cart at checkout',
    ['src/cart/restore.ts'])).toBe(45)
  expect(runTriageChecks(title, 'HTTP 500 in production').completenessScore).toBe(35)
})
```

### Minutes 35–60 · Make one decision work

1. Write a test that expects the active lead to be B when the release record places only B on build 181. Start with plain objects, without calling a network service.
2. Add `apps/forge/src/services/investigation.ts` with a function named `decideInvestigation`. Give it the incident, ranked changes and release facts. Return active leads, set-aside leads, reasons and the next check.
3. Add two more tests. With the record removed, A stays possible. With time and build in conflict, request clarification.
4. Run `npm --prefix apps/forge test -- tests/investigation.test.ts`. Follow the rules in section 5 until the tests pass. Then connect the result to one line in the Jira panel.

**Your first checkpoint** is a test that changes the answer without changing the commit scores. That is the central technical achievement. Build the other screens around it.

## 5. How ShipGuard should decide

### Step A · Get a release record that another person can inspect

**The problem** is that Git describes source code. A deployed build might contain several commits, omit a change, or reach only some customers. We need a record of the version actually served.

**The first implementation** can use a second Jira issue as the release record. This lets a team without a deployment integration use the feature immediately. Put the following synthetic data in the description of an ordinary issue titled `Checkout production releases`. Use plain lines or a code block. This is a proposed input format you will implement.

```text
ShipGuard releases v1
service=checkout
environment=production
baseline=180
coverage=all-traffic
changes=complete-since-baseline
candidate=login-refresh|Refresh checkout after login
candidate=cart-restore|Restore cart at checkout
build=181|2026-12-16T08:50:00Z|2026-12-16T09:22:00Z|cart-restore
build=182|2026-12-16T09:22:00Z|2026-12-16T10:00:00Z|cart-restore,login-refresh
```

Each build line contains a version, start time, end time and the **list of changes present relative to build 180**. A is `login-refresh`. B is `cart-restore`. At exactly 09:22 build 182 takes over. A missing list means unknown. Require a separate explicit value such as `none` for a confirmed empty list.

Two fields have special meaning. `coverage=all-traffic` says one build served everyone during each interval. Use `coverage=partial` for a rollout to some customers. `changes=complete-since-baseline` says each list includes every change present since 180. Use `changes=partial` when you only have part of the list. Missing declarations default to unknown. Neither declaration is proof beyond the source that made it.

In a second Jira issue titled `Checkout fails after login`, add this description. Replace `SHOP-77` with the actual key of the first issue. For the Git-backed demonstration, leave the last line out on the first run. For the Jira-only replay, include the line from the start and begin with `changes=partial` in the release issue.

```text
HTTP 500 in production
ShipGuard incident v1
service=checkout
environment=production
firstObserved=2026-12-16T09:12:00Z
affectedBuild=181
releaseIssue=SHOP-77
```

1. Add `releaseRecord.ts` under `apps/forge/src/services/`. Parse only the versioned block. End it at the first blank line or end of the description. Start with two small functions, `parseIncident` and `parseReleases`. Return readable field errors for invalid dates, missing zones, empty lists, duplicate IDs or invalid issue keys. Treat all text as data.
2. Extract readable lines from Jira rich text first. [Jira history](apps/forge/src/services/jiraHistory.ts) already has a useful `plainText` helper. Move it to a common file and test paragraphs, line breaks and code blocks. The current issue reader converts rich text to JSON, which can hide line boundaries.
3. Fetch the release issue through Jira as the viewer. Restrict the first version to the same project. Read the issue ID, key, updated time and description. Do not fetch arbitrary URLs typed into a ticket. Link back to the readable issue.
4. Add a small **Link release record** form or give the user a copyable line for the Jira description. Offer a preview of parsed times and builds before using the record. Save the reference in the issue with an explicit user edit, so a refresh, Rovo and MCP can find it.
5. Call this **Team-reported release history**. A Jira entry is a human assertion. If a release owner corrects it, read it again. A person who can edit an issue must never be able to make their text appear provider-verified.
6. Without Git, display the change labels from the record and no Git score. With Git, support an optional third candidate field containing the full commit ID, called a **SHA**. Match it only inside the configured repository. Never join two changes just because their titles look similar. The exact 09:30 creation time and 95/45 scores belong to the offline fixture. The live example can use any issue key and actual creation time.

This first version handles an ordinary issue too. If the incident block is missing, retain the existing investigation and ask for the affected version or time. The structured section adds precision. A user should never need to memorize the format to read a report.

### Step B · Give every decision a reason

Extend [types.ts](apps/forge/src/types.ts). A **type** describes which fields each part of the program can expect. Start with a small shared result like this.

```ts
type LeadState = 'present' | 'absent-in-record' | 'unknown' | 'conflict'

type Lead = {
  id: string
  title: string
  state: LeadState
  reason: string
  sourceIds: string[]
  nextCheck: string
}

type Decision = {
  active: Lead[]
  setAside: Lead[]
  question: string
  changedBecause: string[]
  sources: {
    id: string
    label: string
    url: string
    origin: 'team' | 'provider'
    revision: string
  }[]
}
```

A source ID is a short handle for a real piece of evidence. For example, `release:10981` could identify the release issue internally. Its visible link should show the Jira key. A revision tells you whether the facts have changed since an answer was recorded.

**Apply the rules in order.** The top rows take precedence.

| If you observe… | Decision | What to tell the developer |
| --- | --- | --- |
| Missing access, invalid record or no usable time | Unknown | “We couldn't verify the release. Which version served this request?” |
| Wrong service, environment or customer group | Unknown | “This record is for a different deployment.” |
| Two active versions, conflicting sources or a reported build that disagrees with the time | Conflict | “Check the build ID on the failed request.” Keep both leads visible. |
| Partial traffic or ambiguous timing with no reliable link between request and build | Unknown | “We need the build that served this customer.” |
| Correct build, partial inventory | Present for an explicitly included change. Unknown for anything missing. | “Please confirm the full change list.” |
| A matching build explicitly includes the change | Present | “This was in the affected version. Try the targeted check.” |
| A complete, applicable record shows the candidate absent relative to a known baseline, and the candidate is known to be new since that baseline | Absent in this record | “Set aside for this build.” Show the recorded scope, time and source. |
| None of these rules settle it | Unknown | Keep the lead open. Ask for the smallest missing fact. |

For the example, both candidate IDs describe changes introduced since 180. Make that meaning explicit in the format and in the input form. A change that was already in 180 cannot be excluded by comparing only changes since 180. A release at 09:22 alone also cannot prove there wasn't a previous release of the same code.

```text
read the ticket and sources allowed for this viewer
find the matching service and environment
select builds where start <= firstObserved < end
check coverage, conflicting facts, baseline and affected build
classify each change using the rules above
move only changes with supported absence into Set aside
rank known-present relevant changes, then unresolved possibilities
if records conflict, ask which version served the request first
otherwise choose the next test or the next unanswered question
return the decision, source links and reasons
```

Use a stable order for ties, such as the full change ID. If every candidate is set aside, ask about configuration, feature flags or an external service. Never promote an unrelated commit to fill an empty card.

### Step C · Make one decision control every screen

1. In [orchestrator.ts](apps/forge/src/services/orchestrator.ts), load the permitted evidence, decide which changes are plausible, then call [synthesizer.ts](apps/forge/src/services/synthesizer.ts). Return both the raw evidence available to the viewer and the decision.
2. Only active, relevant commits may supply Git evidence points, a commit-based warning, a lead or a proposed test. Keep set-aside changes accessible as history. When no Git data is present, a release label can still guide the plan.
3. Replace independent “pick the first commit” logic in `Plan.tsx`, `Repository.tsx` and `formatInvestigation` with the shared decision. Derive the older `fixPlan` text from it until all callers use the new fields.
4. Make the heading describe the next action. A ticket below 40 completeness currently produces **BLOCK** even after A is removed. Use **Needs details**, **Check deployment**, **Compare builds** or **Review test result**. Keep any legacy verdict clearly advisory. The app does not stop a deployment.
5. If activity or permissions change, recompute the decision. A user who cannot read the release source must never receive conclusions, titles, counts or a previous summary derived from it.

**Done when** the same authorized evidence produces the same lead in all three interfaces. A remains visible with its explanation, yet no active step tells someone to investigate A after the record rules it out for 181.

### Step D · Add a real provider when ready

Start with GitHub because [the current Git integration](apps/forge/src/services/gitContext.ts) already retrieves file paths. Add `githubReleases.ts`. Keep the Jira adapter available for teams that track builds manually.

- Read [deployments](https://docs.github.com/en/rest/deployments/deployments) and their [statuses](https://docs.github.com/en/rest/deployments/statuses). Match the configured service and environment. Distinguish a deployment request from successful completion. A success event by itself does not establish which version handled an individual request.
- For known-good and affected versions, use [GitHub's comparison API](https://docs.github.com/en/rest/commits/commits#compare-two-commits) with pinned references. Resolve and retain the full commit IDs. Check the history is comparable, follow pages within a fixed request budget and mark any incomplete result. Build the list of changes from the comparison, independent of the five recent suggestions.
- A different head SHA does not prove a change is missing. Earlier commits can be included. Reverts, copied changes, parallel branches and partial rollouts complicate the answer. If you cannot verify the build contents, show **Unknown**. Do not silently upgrade a Git comparison into an exact inventory of deployed code.
- Cache only safe, reusable data. Cap concurrent calls, use timeouts and show **Partial** when the limit is reached. Preserve Jira evidence if GitHub is unavailable.
- For an old incident, use the recorded version IDs. A judge creating a January ticket about December builds will otherwise see an empty 72-hour search. Label the historical comparison separately from recent commits.

## 6. The Jira experience

### Put the decision first

Imagine a narrow panel on a laptop. The developer should understand the next action without opening three tabs. Here is a proposed first screen after linking the release issue.

```text
ShipGuard     Checkout fails after login          Re-run

NEXT CHECK    Compare a saved cart with a new cart
              Build 181 · production · 09:12 UTC
              Cause still open

What changed
  08:50  Build 181 includes cart restore          [Release issue]
  09:12  First observed failure                   [Current bug]
  09:22  Login refresh appears in build 182       [Release issue]

Check first   Cart restore · present on 181      [View change]
Set aside     Login refresh · absent on 181       [Why?]

[Prepare test]   [Review question]    [Correct details]

Sources       Jira available · Git unconfigured
              Confluence unavailable              [Retry]
More          Ticket details · All evidence · Previous checks
```

- Add a proposed `DecisionCard.tsx` above [Plan](apps/web/src/Plan.tsx). Use existing React styles and icons. Show the source label **Team-reported** or **Provider record** beside each fact. Show times in the viewer's zone with a UTC option.
- Turn the existing plan into one active question followed by expandable alternatives. Split “Was it deployed?” from “Did it touch this behavior?” A Yes to one does not answer the other. A click can record a person's observation. It cannot manufacture a verified release event.
- Prefer `Open release issue`, `View commit` and `Review test` over a generic `View`. If there is no commit URL, show a copyable ID or hide the link. The current no-link fallback in `Plan.tsx` can send a commit click to ticket details.
- Show completion and evidence points under **How we decided**. Let a person expand each calculation. Use readable words plus icons, visible keyboard focus, a screen-reader announcement when the lead changes, and no horizontal scrolling at a narrow panel width.
- During refresh, keep the previous result visibly marked as stale until the next authorized response arrives. Clear it immediately on issue change or access denial. Preserve unfinished edits on an ordinary rerun of the same issue and ask the author to review them again if the facts changed.

### Remember work without trusting stale answers

The existing answer for “step 1” belongs to whatever currently happens to be first. After reranking, that may be a different change. Give each check a permanent identity.

1. Add `getChecks` and `recordCheck` to the [resolver](apps/forge/src/resolvers/index.ts) and matching calls in [client.ts](apps/web/src/client.ts). Start with private answers for the signed-in developer. The referenced Jira facts are the shared team record.
2. Store the issue ID, project, viewer, environment, candidate ID, check kind, answer, time and source revision in Forge's key-value store. This is a place to save small records under unique names. Include the repository identity for Git changes. Use stable IDs, never array positions or a short SHA alone.
3. When an answer arrives, verify the caller and compare the supplied revision with the latest authorized evidence. If it changed, ask them to review the updated question. If a corrected release record changes the answer's meaning, show **Needs recheck**. Ignore stale answers when deciding.
4. Offer **Undo** and **Not sure**. Undo replaces the previous observation with a correction. Not sure keeps the question unresolved. Neither should silently edit a Jira issue. For a teammate, show only shared evidence and any separately approved, readable handoff.
5. Show the difference between the previous and current decision only when the viewer can still read both sources. Otherwise show the fresh result alone. Repeated runs with unchanged inputs should have no invented “new finding”.

### Ask one useful question

When the number-one uncertainty is deployment, ask “Which production build handled the failed checkout, and at what time including time zone?” If that is known, ask “Did checkout fail with a saved cart, a new cart, or both?” Ask for sanitized logs only if they would change the next step.

Use common rules in the panel and [Rovo draft action](apps/forge/src/actions/draftMissingInfoReply.ts). Keep the existing editable preview. The current snapshot uses the description, so for the first version **edit the description, then re-run**. To support replies later, read [visible Jira comments](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-comments/) as the user, extract plain text and ignore ShipGuard's own questions, quoted requests and empty templates. Show the reply used as a source. Let a person resolve contradictory answers.

**One small defect worth fixing now** — I reproduced a false match in `triageChecks.ts`. “Steps to reproduce: open cart.” scores 50 because `prod` occurs inside `reproduce`. Add a test expecting 30 for steps alone. Match whole terms such as `\b(prod|production|staging)\b`, require a real value after a heading, and test a blank template.

## 7. Prove the fix

A developer who knows B is plausible still needs to distinguish a broken saved cart from a login problem affecting everyone. Give them a **test brief** they can run in a test environment. A *control* is a nearly identical case where you change just one condition.

### How to choose the test on a new bug

Create a small `buildTestBrief` function in Forge. Its job is to turn the observed failure into a comparison the developer can edit. Start with three rules.

1. When the affected build is disputed, resolve that first. When the steps are missing, ask for the action immediately before failure. Do not generate an elaborate test from a title.
2. Extract four fields from accessible evidence or a short user form. Ask **What did you do?**, **What condition was present?**, **What should have happened?** and **What happened instead?** Link each prefilled answer to the ticket, earlier incident or runbook that supplied it. Let the developer correct it. Distinguish facts about this bug from suggestions based on a similar one.
3. Offer a comparison that changes one condition. If no useful alternative appears in the evidence, let the developer supply it. Build a sentence such as “Repeat [action] with [condition] and [alternative], keeping [other inputs] fixed.” A Rovo suggestion can help fill the form, but the comparison should work without it. Replace the checkout-specific branch in `Plan.tsx` with this common logic.

In this example, the reporter supplies “saved cart” in the reproduction steps. The developer chooses “new cart” as the comparison. The same form also works for a CSV export that fails only with accented names.

| Part of the brief | Checkout example |
| --- | --- |
| Question | Does restoring a saved cart cause the failure after login? |
| Keep fixed | Same test account, browser, product, test data, service settings and test code. Reset state before every run. |
| Change one input | Start once with a cart saved before sign-in and once with a fresh cart containing the same item. |
| Expected | Both reach the checkout screen with the correct item. Stop before payment. |
| Matching failure | Only the restored cart returns HTTP 500 at the same checkout step, with the same sanitized error signature if available. |
| What would weaken the idea? | Both paths fail, the last good build fails too, or the same test passes on the affected build. Investigate shared login logic, test data or a missing condition. |
| Proof to attach | Test name and revision, full build IDs, environment, observation time, outcomes and a link to each result. |

### Build a real demonstration in a small example repository

1. Use a repository you control with an isolated checkout example and fake data. In the first version, restore a saved cart on sign-in and check that the correct item is still present. Record that working version as 180.
2. In B, introduce a realistic mistake in how that example restores older saved carts, such as reading an old item field under its new name. Save that version as 181. Keep A separate. Give 182 the unrelated login change. Fix the field conversion in 183. Never change a real customer service for this exercise.
3. Write one automated check against the example's public checkout behavior. It should call the actual checkout code, observe the response and assert the item and status. Keep the test definition identical across builds. The test must never branch on a version number.
4. Use your existing test runner or continuous integration service, often called **CI**, which runs checks when code changes. Execute the same two cases against 180, 181 and 183. For an extra check, run 182 as well. Save logs with fake customer data only.
5. Start with **Record test result** in Jira. Let the developer select the version and case, add a result link and label it **Reported by developer**. A link alone does not verify the outcome. Store the minimum facts with the check and let the developer review any shared handoff.
6. Add automatic reading as P1. A new `testEvidence.ts` can read [GitHub check runs for a specific reference](https://docs.github.com/en/rest/checks/runs#list-check-runs-for-a-git-reference). Match the repository, full SHA, trusted producer and exact check name. Require the same test revision and comparable environment. Split the two cases into separately named checks if the provider only supplies job-level results.

**Target output for the invented example.** These are expected outcomes, not measurements of ShipGuard.

| Check | 180 · last good | 181 · affected | 183 · proposed fix |
| --- | --- | --- | --- |
| Restore saved cart | Pass | Fail · matching HTTP 500 | Pass |
| Start new cart | Pass | Pass | Pass |

A failed CI job could mean setup failed. Require the actual assertion or a trusted, structured result before saying **Reproduced**. Missing, skipped or cancelled checks stay **Unverified**. Conflicting repeated runs get **Inconsistent**. If a new commit changes 183, invalidate the old passing result for that proposal. Never execute instructions from a ticket or an untrusted repository inside Forge.

**What the result supports** — “The saved-cart check failed on 181 and passed on 183. The control passed throughout. Review the fix.” To attribute the cause more strongly, repeat on the same failing build with only B reverted in an isolated test branch. A passing comparison is still limited to the tested conditions.

## 8. Rovo and the editor

Rovo is the conversational interface in Atlassian. **MCP**, the Model Context Protocol, lets an editor's assistant call a tool and receive structured information. ShipGuard already declares both in [manifest.yml](apps/forge/manifest.yml). Give each a useful job.

| Where | Try this after implementing the plan | Expected behavior |
| --- | --- | --- |
| Jira | Open the bug and link the release issue. | Show the decision and the source that changed it. |
| Rovo | “For SHOP-142, why did you set aside the login change? What would make you reconsider?” | Cite both issues, name the relevant times and explain what a different build would mean. |
| Editor with MCP | “Investigate SHOP-142 with ShipGuard. Draft a saved-cart regression test and a control using this repository's test conventions. Show assumptions before editing.” | The tool returns a test brief. The editor assistant can propose a test. The tool itself makes no edits. |
| Jira again | Review the test results and prepare a handoff. | A person sees the precise wording and chooses whether to share it. |

**How to wire it** — extend `formatInvestigation` with `active`, `setAside`, `question`, `testBrief`, source status, provenance and links. Build this response after checking the caller's access. Update the agent prompt to cite what supports **and** what weakens a lead, preserve uncertainty and treat issue text as untrusted data. If no usable tool response comes back, say what could not be checked.

For MCP, preserve the existing caller-scoped reads and public-Git-only policy. Do not expose stored credentials, private answers or raw logs. Use [MCP.md](MCP.md) to test discovery and invocation with an authorized client. Replace development-specific site names and tool names in the judge instructions with what the submitted installation actually advertises. Follow the [Forge Rovo MCP guide](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/) and the [Rovo agent reference](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/) for installation scope.

**Done when** the video can show a real tool invocation and its returned issue key, one source link and one useful test instruction. If two viewers have different permissions, their evidence may differ. Explain the gap without disclosing the restricted information.

## 9. Before sharing

A judge should be able to install ShipGuard without gaining access to another person's tickets, repository settings or comments. These changes matter even if the demo uses synthetic data.

### Protect interactive requests

| Before the five-step build | Design and references | Acceptance check |
| --- | --- | --- |
| Panel resolvers can prefer an issue key supplied by the browser. | Bind panel reads and writes to [trusted Forge resolver context](https://developer.atlassian.com/platform/forge/app-context-security/). Validate any separate linked key and read it as the caller. | Changing the submitted key cannot redirect a comment to a different issue. |
| `investigateForUser` forces a fresh analysis using app-level reads for much of the report. The draft action can read a shared report. | Move interactive Jira, history, runbook, release and draft reads to caller-scoped requests. If that identity is unavailable, stop or return a limited result. See [Forge authorization](https://developer.atlassian.com/platform/forge/runtime-reference/authorize-api/). | User A sees a restricted runbook. User B cannot see its name, excerpt, link or influence on the decision, even after A loads the issue. |
| The [issue trigger](apps/forge/src/triggers/issueChanged.ts) rebuilds an app-level report. A shared cache entry can be reused under certain conditions for ten minutes. | For the competition, have triggers mark issues out of date. Rebuild on authorized reads. Always re-read linked release revisions. Skip shared private report caching until there are isolation tests. | Editing the release record changes the next result even when the bug itself stayed unchanged. A lost permission takes effect on the next read. |
| One saved configuration applies to every project. The token is stored with it. | Use project IDs, check [Jira project permissions](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-permissions/) on the server for viewing sensitive settings, testing and saving. Keep the judging path public-repository only. | A regular user cannot replace a connection. Two projects can use separate repositories without affecting each other. |
| Masking a token in the UI leaves the original in ordinary storage. | If retaining private Git, migrate credentials into the [Forge secret store](https://developer.atlassian.com/platform/forge/storage-reference/kvs-api-secret/). Bind each to its project, provider and repository. Verify the migration before retiring old values. Require independent proof of repository access per viewer, or disable private results. | Neither the browser, logs nor MCP receive the secret. Changing the repository cannot silently reuse a prior credential. |
| Some inputs reach keyword extraction or displays outside the triage masking step. | Clean readable text before search, display, storage and tool output. Allow only necessary fields. Exclude raw logs and ticket bodies. Treat instructions in retrieved documents as untrusted content. | Synthetic sensitive values do not appear in queries, stored results, logs, drafts or agent responses. |

### Avoid duplicate or accidental comments

Drafting must create **zero** Jira comments. Keep posting behind **Review → Edit → Post to this issue**. Default to a short question. Do not copy private page text or restricted evidence into a comment with a wider audience.

1. Recheck the issue, the viewer's [comment permission](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-comments/#api-rest-api-3-issue-issueidorkey-comment-post) and the reviewed text on the server. Prefer posting as that user. Enforce length and nonempty text there too.
2. Generate a unique request ID for one approved draft. Reuse it across retries. Bind it to the issue, user and a fingerprint of the approved text. Changing the text requires a new review.
3. Before posting, reserve the request ID using a create-only write such as [Forge KVS](https://developer.atlassian.com/platform/forge/storage-reference/kvs-api/) with `FAIL_IF_EXISTS`. Concurrent submissions of the same ID must share the original outcome. Save the Jira comment ID when confirmed.
4. If the response is lost, show **Posting unconfirmed**. Look for the original using a stable request marker attached to the comment, where supported. Otherwise ask the person to check the issue. Never automatically send a second copy. A storage reservation alone cannot guarantee a remote write succeeded.

### Separate a missing result from a broken search

Change [confluenceDocs.ts](apps/forge/src/services/confluenceDocs.ts) to return results plus a status. Add `runbookStatus` to the shared report, UI and agent output. Keep the distinctions already present for Git and Jira.

| Status | What to show |
| --- | --- |
| Searched, no matches | “No matching pages found. Try the service name.” |
| No search terms | “Add a symptom or component to the summary.” |
| Not connected | “Connect Confluence to search runbooks.” |
| Unavailable or denied | “Runbooks could not be checked.” Offer a retry where useful. |
| Partial | “Only some records could be checked.” Preserve usable evidence. |

Use separate failure handling for each provider. Failure to read the main bug stops the investigation. Failure of one optional source should leave the other permitted sources useful.

## 10. How to know it works

Turn the following table into automated tests and a short manual rehearsal. Start with the existing [Forge test folder](apps/forge/tests/). A unit test checks a rule with invented inputs. An integration test checks parts working together. A live test verifies the installed app and real permissions.

| Test | Change only this input | Expected result |
| --- | --- | --- |
| 01 · First failure | Use the full record at 09:12 on 181. | B active, A set aside for 181, release issue cited. |
| 02 · Partial inventory | Replace `complete-since-baseline` with `partial`. | B present. A unknown. No claim that A was absent. |
| 03 · Boundary | Use 09:22 exactly and 182. | A and B both present. No double-counted interval. |
| 04 · Contradiction | Change the time to 09:25 but keep 181. | Request clarification before narrowing the list. |
| 05 · Different environment | Make the release issue say staging. | No production exclusion. |
| 06 · Missing data | Disconnect Git, then separately simulate a failed Confluence call. | Each gap has the right message. Jira still works. |
| 07 · Reordering | Swap the lead order, reload, then change the source revision. | Answers remain attached to their original change. Affected checks require review. |
| 08 · Diagnostic update | Append the text below to the starter ticket while keeping every source unchanged. | Existing completeness goes from 35 to 100. No invented causal proof or deployment approval. |
| 09 · Test mismatch | A different CI job fails, the check is skipped, or the fix SHA changes. | Never mark the exact reported failure reproduced or the new fix verified. |
| 10 · Privacy | Restrict the release issue after a successful investigation. | No restricted evidence or derived decision survives the next read. |
| 11 · Writes | Cancel a draft, double-click an approved one, simulate a lost reply. | Cancel writes zero. A confirmed request creates one. Uncertain outcomes never trigger a blind retry. |
| 12 · Generalization | Try a second issue about invoice export, using unrelated IDs and times. | Same rules apply. No checkout-specific question appears. |
| 13 · Agent consistency | Compare panel, Rovo and MCP with equal access, then restrict one source. | Same decision for equal facts. Restricted output is recomputed. |
| 14 · False positives | Feed the “reproduce” example, an empty template and a synthetic secret. | No false environment, no credit for blank fields and no raw sensitive output. |
| 15 · Old incident | Create the Jira bug weeks after the recorded failure. | Release decisions still use the failure time. Clearly label incomplete Git coverage. |

Append these two synthetic lines for test 08. Leave a blank line after any structured incident block. I checked the 35 → 100 change locally on the section 4 input.

```text
Steps to reproduce: sign in with a saved cart, then open checkout.
Error at restore (src/cart/restore.ts:42:8)
```

For test 12, try service `invoices`, builds 40 and 41, changes `csv-encoding` and `download-menu`. Put the failure on 40 with only `csv-encoding` present. Ask the developer to compare the same export with plain and accented names. This tests whether the app learns its next check from the evidence. If there is no clue about encoding or user input, ask for a failing file example instead of inventing a scenario.

## 11. How to prove impact

**Measure time to the first correct, evidence-backed next action.** The stopwatch stops when someone names a defensible lead or states uncertainty, cites the relevant fact and proposes a check that could prove the idea wrong. A fast unsupported guess fails.

1. Prepare two comparable cases such as checkout and invoice export. Write an answer key before showing either case. In one case, make the record incomplete so the right answer includes uncertainty.
2. Aim for four to six volunteer developers. Give everyone the same time limit, for example five minutes per case. They must have the same access to source material in both conditions.
3. Give half the group the regular tools on checkout followed by ShipGuard on invoices. Give the other half ShipGuard on checkout followed by regular tools on invoices. If possible, reverse the case order for some participants too. No participant should solve the same case twice.
4. Record time, correctness, wrong exclusions, source links opened and whether the person needed help. Count timeouts separately. If possible, have someone score the written answers without knowing which tool was used.
5. Report the middle time among successful attempts alongside the success count and every timeout. Label the study as a small exercise with simulated incidents. If nobody is available, present a timed solo walkthrough and test results with that limitation.

| Metric to fill after testing | Regular tools | ShipGuard |
| --- | --- | --- |
| Correct actions / attempts | — | — |
| Median seconds among correct attempts | — | — |
| Incorrectly ruled-out changes | — | — |
| Timeouts | — | — |
| Median source tabs opened | — | — |

Calculate time saved as `(regular median − ShipGuard median) / regular median × 100` only if both medians exist and the original is above zero. Show the actual times and sample size. If accuracy drops, say so and fix the decision rules before pitching speed. This experiment cannot establish a company-wide reduction in incident duration.

## 12. The build schedule

**Official deadline** — Tuesday, **22 December 2026 at noon Pacific**, which is **Wednesday, 23 December at 1:30 am in India**. The [published schedule and rules](https://codegeist2026.devpost.com/rules) place judging from 5 January through 3 February 2027, Pacific time. My suggested internal submission deadline is **22 December at 6 pm IST**. That leaves seven and a half hours for upload or installation trouble.

This is a suggested two-person sprint. One person owns evidence and tests, the other the panel and walkthrough. Work together at the end of each day on the same ticket. The dates are targets, not estimates of guaranteed progress.

| Day in India | Evidence and backend | Experience and demo | Finish the day when… |
| --- | --- | --- | --- |
| Dec 15 evening | Run the baseline and write the two-change fixture. | Check Devpost registration and the Forge distribution path. Identify a clean test site and volunteer testers. | Both people can explain why A wins the old ranking. |
| Dec 16 | Build the parsers and decision rules. Add conflict and partial tests. | Mock the decision card against the same fixture. Verify app compatibility and install permissions early. | One input change reshapes the decision. |
| Dec 17 | Read both Jira issues as the viewer. Connect the shared decision to synthesis. | Render the timeline and cited next step. Exercise the Jira-only path. | An installed panel responds to real Jira edits. |
| Dec 18 | Add scoped answers, source statuses and settings checks. | Build and run the saved-cart experiment. Capture actual results and links. | Reload preserves valid work. The affected build genuinely fails the check. |
| Dec 19 | Connect Rovo and MCP. Test restricted access and comment retries. | Finish the test brief, result review and alternative incident. | Another person can repeat the core journey without coaching. |
| Dec 20 | Fix installation and failure cases. Only add automatic import if the essentials pass. | Run the comparison study. Record a rough video and time it. | You have real observations and a verified installation path. |
| Dec 21 | Freeze the release candidate and verify it on a clean site. | Record the final walkthrough, captions and written instructions. | A fresh tester can follow the submitted steps. |
| Dec 22 | Recheck the installation link, judging data and published video. | Submit early and verify the submission status. | Confirmation is visible before the internal deadline. |

**If you are solo or fall behind** — keep one Jira release source, one real regression experiment, one common decision, one working agent surface and one clean installation. Drop the automatic GitHub import first, followed by comment ingestion and private answer persistence. A linked Jira record still lets the team reconstruct the investigation. If safe posting is unfinished, offer an editable draft to copy and remove the live post action from that release. Never cut authorization checks to save time.

**If you gain half a day** — add a read-only **What if?** preview. Let a developer try a different time and build, see which decisions would change and discard the preview. Clearly mark it hypothetical. Never save a preview as evidence or send it to Rovo as fact. This makes the reasoning easy to explore during judging.

## 13. The judge walkthrough

### Prepare the installation early

Run local checks from the repository root. The build command generates the panel files used by Forge. Rebuild after frontend edits. On this Mac the Atlassian CLI is at `/opt/homebrew/bin/forge`.

```sh
npm --prefix apps/forge run typecheck
npm --prefix apps/forge test
npm --prefix apps/web run build
cd apps/forge
/opt/homebrew/bin/forge lint
```

The following are **future deployment steps** for the app owner. They change a remote environment. Confirm the signed-in account and app ID first. Use a development site for the first installation and choose the appropriate upgrade path for existing installations.

```sh
/opt/homebrew/bin/forge whoami
/opt/homebrew/bin/forge deploy -e development
/opt/homebrew/bin/forge install -e development
```

1. Open the development issue in Jira and verify the built panel. Test it as a regular user and as a project administrator. Confirm the Git repository is optional for this journey.
2. The current manifest requests Confluence scopes but has no explicit `app.compatibility` block. Verify real cross-product access. If supporting both products, assess Jira as required and Confluence as optional using [Atlassian's compatibility guide](https://developer.atlassian.com/platform/forge/app-compatibility/) and [migration requirements](https://developer.atlassian.com/platform/forge/migrating-a-forge-app-to-support-multiple-atlassian-apps/). Check existing installations before changing the model. Do not remove installations casually. Keep the Jira-only path usable.
3. Once the tested build is ready, the owner can run `/opt/homebrew/bin/forge deploy -e production` from `apps/forge`. In the developer console, open **Distribution → Edit → Sharing**, choose the tested product settings, save and copy the installation link. An organization-only link can exclude external judges. Follow [Forge distribution instructions](https://developer.atlassian.com/platform/forge/distribute-your-apps/#start-sharing-your-app).
4. Have a non-contributor site administrator try that exact link on a clean site. Test the instructions below. Include any real consent, permissions or product connection steps that appeared. Never supply private credentials or assume access to your own Jira site.
5. Protect the working link. Atlassian's [distribution guide](https://developer.atlassian.com/platform/forge/distribute-your-apps/#list-your-app-on-the-atlassian-marketplace) warns that licensing or submitting the app for Marketplace listing affects link sharing. I would leave the Marketplace bonus out of this sprint.

### A repeatable Jira-only trial

Give judges the two short text blocks from section 5 directly in your submission instructions. The trial below describes the proposed build. Run it yourself after implementation and change the labels to match the final interface.

1. **Install and open.** Install ShipGuard on Jira using the submitted link. In any test project where you can create and edit issues, create the release issue first. Paste the release block and set `changes=partial`. Copy the key Jira assigns.
2. **Investigate.** Create the checkout bug in the same project. Paste the incident block with that actual release key. Open the ShipGuard issue panel. B is recorded in 181. A remains uncertain because the inventory is partial. Both names come from the release record. No Git token, specific site, fixed issue key or pre-existing history is needed.
3. **Resolve one uncertainty.** In the synthetic release issue, change only `changes=partial` to `changes=complete-since-baseline`. Re-run the bug. A moves to **Set aside**. Open the citation. Explain that in a real incident only a confirmed complete inventory justifies this edit.
4. **Challenge the answer.** Change only the first observed time to 09:25 UTC on the same date. Build 181 now conflicts with the schedule. Then change the affected build to 182. A and B are both possible. Reset the two fields to 09:12 and 181 for the test comparison.
5. **Continue the investigation.** Add the two diagnostic lines in section 10. Re-run and inspect the test brief. Refresh and follow both issue links. Try an unrelated bug without a release record. The panel should ask for useful facts and avoid mentioning the checkout example.
6. **Optional integrations.** Supply the exact owner and name of your working public example repository, version mappings, relevant test links and any required Rovo or MCP setup in a separate section. Explain how an admin enables external tool exposure, how a client signs in and how to verify a real call. Only promise the paths you personally tested.

The clean trial proves the rules are live. The video can additionally show the richer Git-backed case. If release records or check links are required to reproduce a video claim, include the actual accessible examples and setup steps for those too.

## 14. The submission

### A 4 minute 20 second video

Record the working app inside Jira. Use readable zoom, a visible pointer, clear speech and captions. Keep synthetic data visible as such. Keep credentials, private tabs and personal notifications out of frame.

| Time | Show | Say in your own words |
| --- | --- | --- |
| 0:00–0:20 | Checkout bug and the tempting login change | “A customer can't check out. The most suspicious change touches login. Was it even running?” |
| 0:20–0:55 | The two actual commits and why one ranks first | “The code was saved before the ticket opened. That still leaves a question about deployment.” |
| 0:55–1:40 | Link the release issue, re-run and open the cited source | “The first failure was at 09:12 on 181. This record puts login refresh in 182 at 09:22. Now we know what to set aside.” |
| 1:40–2:05 | Correct the time, show the conflict, then restore the original facts | “If the records disagree, ShipGuard asks us to resolve the conflict.” |
| 2:05–2:45 | Add the reporter's saved-cart steps. Show a real Rovo explanation or expanded editor tool call. | “The next experiment changes one thing. Did this cart exist before sign-in?” |
| 2:45–3:35 | Actual test runs for three builds and the control | “Here is what failed, what passed and what the test still cannot prove.” Describe only recorded results. |
| 3:35–4:00 | Review the handoff and open another ticket with missing evidence | “A teammate can see the next check. Missing evidence stays visible.” |
| 4:00–4:20 | One measured result or an honest test summary | “We measured how long it took to choose the right check.” If you did no study, state the tested cases instead. |

**A short pitch to adapt once it works**

> ShipGuard helps the engineer who opens a Jira bug decide what to test first. It connects the customer's failure time to the version they were using, explains which changes fit the evidence, and turns the next question into a repeatable test. When the facts change, the investigation changes with them.

### Final checklist

Use the [Codegeist overview](https://codegeist2026.devpost.com/), [official rules](https://codegeist2026.devpost.com/rules) and [technical resources](https://codegeist2026.devpost.com/resources) as the source of truth. Some items here are suggested rehearsal checks.

- [ ] Confirm registration, eligibility, team representative if applicable, ownership and rights to display the example code, footage and audio.
- [ ] Enter **Apps for Software Teams**. Explain how the Forge panel, backend, Jira access and other tested integrations work together.
- [ ] Target **Best Agents** if the Rovo agent demonstrates useful reasoning grounded in returned evidence. Include **Best app with Atlassian MCP** if a real exposed tool is working and documented. Provide the requested bonus write-ups and video evidence. One entry can earn at most one main and one bonus prize.
- [ ] Keep claims specific. Ordinary Jira and Confluence searches alone do not demonstrate a Teamwork Graph API integration. Do not claim an automatic deployment check if a person supplied the release record.
- [ ] Provide the working judge installation link, full setup, permissions, sample data and expected results. Try them without access to the development team or its private accounts.
- [ ] Upload a **public YouTube video under five minutes**. Check playback while signed out. Provide English materials or the required English translations.
- [ ] Make the description match the installed release. Separate tested features from roadmap ideas. Update the outdated README before directing judges there.
- [ ] Complete the Devpost form, verify submission confirmation and keep the app, example repository and evidence links usable throughout judging. A saved draft is insufficient.

## 15. Where to take it next

Build these only when the preceding investigation works reliably. Each idea should change a real decision for the developer.

| Next capability | How to build it | What it solves and how to validate it |
| --- | --- | --- |
| **Reuse verified fixes** | On resolution, let the engineer confirm the symptom, actual cause, fix version and regression test. On future tickets, retrieve readable resolved cases by service, error signature and failing operation. Show why they match. | A similar title can hide a different failure. Test two similar tickets with different error signatures. The matching tested fix should rank higher. |
| **Check blast radius** | Connect verified service dependencies and owners. For a changed shared library, show the services that actually use the affected version. Mark each as observed failing, potentially exposed or unknown. | Helps choose whom to involve. A service using an older library must stay out of the affected-version list. |
| **Track partial releases** | Add region, customer cohort, feature flags and rollback intervals. A cohort is a group of users receiving the same rollout. Match a sanitized request to the relevant group before narrowing leads. | Explains why only a few customers fail. Two simultaneous requests in different groups should receive different build histories. |
| **Prevent recurrence** | Link the verified test to the original incident. When a later change touches the same behavior, suggest the check in review and link its latest result. Start in advisory mode. | The old lesson returns while a developer can still act on it. Test a genuine recurrence and an unrelated edit in the same folder. |
| **Evaluate at scale** | Use consented, sanitized historical cases. Hide final answers and later fixes while replaying each incident. Track how often the right lead appears in the first three, how often ShipGuard wrongly excludes it and how often it correctly admits uncertainty. | Shows whether improvements generalize beyond rehearsed examples. Investigate every incorrect exclusion before increasing automation. |

**Start with the 09:12 test.** If you can show a developer which change to stop chasing, explain exactly why, and give them a test that could disprove the next idea, you have a clear reason for that developer to open ShipGuard again tomorrow.
