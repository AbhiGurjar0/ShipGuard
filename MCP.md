# ShipGuard MCP from scratch

Imagine you are debugging checkout in your editor. You ask “Investigate CLSD-6 with ShipGuard.” The editor can ask ShipGuard for real evidence, then use it to answer you.

**Model Context Protocol (MCP)** is a standard way for an AI application to discover tools, learn what input they need and call them. A tool is a named operation. The AI can choose a tool based on its description. Your TypeScript code decides what that tool actually does.

## Who does what?

| Term | In this project |
| --- | --- |
| Host | An AI application such as VS Code with Copilot Chat. It shows the conversation and approval prompts. |
| Client | The part of the host that communicates with the MCP server. |
| Server | Atlassian runs the HTTP endpoint that lists and calls ShipGuard tools. You can leave the terminal closed. |
| Tool | `shipguard-investigate` takes one Jira key and retrieves a report. It cannot post comments or edit settings. |
| Schema | The description of valid input. Here the required field is a string named `issueKey`. |
| OAuth | Atlassian asks you to sign in, choose the site and approve the client's access. The client manages the resulting access token. |
| Forge | Runs your handler and analysis code. Jira and Confluence provide evidence visible to the caller. |

MCP also supports resources (readable data) and prompts (reusable instructions). ShipGuard uses the tools capability. Your existing Rovo agent can already call its own declared actions directly. External tool discovery and execution are a separate test.

## Follow one investigation

1. The client connects to the endpoint below. During `initialize`, client and server agree on protocol capabilities. The server can ask the client to authenticate.
2. The client uses `tools/list` to discover available operations. Atlassian may first show a discovery tool containing the app tag `shipgrd`.
3. When you ask about CLSD-6, the client uses `tools/call` with the name advertised by the server and arguments like `{"issueKey":"CLSD-6"}`. The client constructs these messages for you.
4. In [manifest.yml](apps/forge/manifest.yml), follow `rovo:mcp.tools` → `shipguard-investigate` → `mcp-investigate` → [mcpInvestigate.ts](apps/forge/src/actions/mcpInvestigate.ts). The handler normalizes the key and rejects invalid input.
5. [investigateForMcp](apps/forge/src/services/orchestrator.ts) reads the issue as the caller, then runs Git, Jira history and Confluence lookups together. It skips the shared report cache and omits the stored Git credential. Private repository evidence can therefore differ from the Jira panel.
6. [synthesizer.ts](apps/forge/src/services/synthesizer.ts) scores the evidence. [formatInvestigation](apps/forge/src/actions/investigateIncident.ts) selects the fields to return. The client can display links, missing details, evidence points and suggested checks. A score measures evidence strength. Verify the cause against the referenced sources.
7. The selected AI client receives the tool output, including accessible ticket summaries and any extracted resolution notes. Use a client approved for that data.

## Connect an external client

**Site admin, once per installation.** Open [Atlassian Administration](https://admin.atlassian.com/), then Apps → Sites → one-atlas-arns.atlassian.net → Connected apps → ShipGuard → Details → Tools. Enable external exposure for the investigation tool. Check the app and site before confirming.

**Codex on this Mac.** ShipGuard is registered in your Codex user settings. The development server advertises `shipguard-investigate_development`. In a new Codex chat, try “Use ShipGuard MCP to investigate CLSD-6 and cite the closest resolved ticket.” To check the registration in your terminal, run `codex mcp get shipguard`. If authorization expires, run `codex mcp login shipguard` and complete the Atlassian prompt. Each Codex user signs in separately.

**VS Code Copilot.** Open the ShipGuard repository root in VS Code. [The workspace configuration](.vscode/mcp.json) registers this remote endpoint for VS Code's built-in MCP support.

```text
https://mcp.atlassian.com/forge/2be95b64-430f-442e-b802-1803954ecd15
```

Press Cmd+Shift+P, choose **MCP: List Servers**, select **shipguard**, then **Start**. Review the server trust prompt and sign in through Atlassian. Select the site above and review the requested access. In a tool-enabled Copilot chat, make sure ShipGuard is selected. Other clients, including the Codex extension, may keep separate server settings. Use the same remote URL for those clients.

## Verify a real call

Ask “Use ShipGuard to investigate CLSD-6. Cite each ticket and page, show evidence points, and identify what remains uncertain.” Expand the tool call and check the input and the returned issue key. A plain text answer alone does not verify that the tool ran.

From apps/forge, check the development log after the call.

```sh
/opt/homebrew/bin/forge logs -e development --since 10m
```

Look for `ShipGuard MCP investigation completed`. Only the MCP handler emits this message. A successful run through Rovo Studio also emits it, so match the time with your client's tool call.

| Symptom | Check |
| --- | --- |
| HTTP 401 before login | The endpoint requires authorization. Complete the client's OAuth flow. |
| No site offered | Check the installed site, admin exposure and the Atlassian account signed in. |
| No tools listed | Confirm the workspace server started, check for a discovery tool, then reconnect after admin changes. |
| Investigation unavailable | Check that the signed-in user can open the issue on that site and review Forge logs. |
| Fewer results than the Jira panel | The MCP handler uses caller permissions and public Git data. Some provider failures can also appear as empty results. |

Local checks from apps/forge are `npm run typecheck` and `npm test -- tests/mcp.test.ts`. These use simulated provider responses. An authenticated client call verifies the full connection.

Further reading includes [MCP architecture](https://modelcontextprotocol.io/docs/learn/architecture), [Atlassian Rovo MCP](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/), [Atlassian's walkthrough](https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/) and [VS Code MCP configuration](https://code.visualstudio.com/docs/agents/reference/mcp-configuration).
