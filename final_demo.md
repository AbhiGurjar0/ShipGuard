# ShipGuard in three minutes

**Open on a broken checkout. End on the result of a test.** The viewer is following one on-call engineer who has to decide whether rolling back a login change would help a customer finish buying a book.

## Before recording

1. In a demo Jira project, create two issues using the descriptions at the end of this guide. Use the key Jira assigns to the release issue in the bug description. Open the bug and its ShipGuard panel in one tab and the release issue in a second. Keep the timeline in UTC.
2. Rehearse the release edit once. After the inventory is marked complete, click **Re-run analysis** on the bug and verify that login moves to **Set aside**. Reset the release to `changes=partial` and re-run before filming the opening.
3. Open **ShipGuard Triage Agent** in Rovo. Rehearse the prompt below using the actual bug key and the complete release record. Check that its reply cites the correct release and proposes the fresh-cart control. If Rovo is unavailable, use the editor’s connected ShipGuard MCP tool for the same issue and show the expanded tool call. Caption the interface you actually use.
4. Prepare the executable example in another tab. From the repository root run `npm --prefix apps/web run dev`, open the printed address with `?release=complete`, then scroll below **Investigation plan** to **Regression test**. Rehearse **Run checkout example**, confirm the six results, then reload for filming.
5. Record the three minutes as separate clips so you can trim typing and loading. Use readable browser zoom, hide notifications, and keep the issue key and evidence labels visible. Label the Jira case **Synthetic incident in Jira** and the local runner **Local checkout example · synthetic builds**.

## Minute 1 · Would rolling back login help?

| Time | Show and do | Suggested narration |
| --- | --- | --- |
| 0:00–0:15 | Start on **Checkout fails after login**. Highlight the saved-cart symptom and HTTP 500. | “A customer signs in, opens their saved cart, and checkout fails. There’s a recent login change. Before we roll it back, was that change even running when checkout broke?” |
| 0:15–0:35 | Open ShipGuard. Hold on **Change list incomplete**. Point to cart restore and the unresolved login change. | “Build 181 served the failed request. The team listed a cart change on that build, but the release inventory is partial. Login is still an open question.” |
| 0:35–1:00 | Open the linked release issue. Show the two build lines. Change only `changes=partial` to `changes=complete-since-baseline`, save, return to the bug and click **Re-run analysis**. | “For this example, the release owner has confirmed the full change list. I’ll update that one fact and ask ShipGuard to check the same bug again.” |

## Minute 2 · Show why the agent changes the investigation

| Time | Show and do | Suggested narration |
| --- | --- | --- |
| 1:00–1:20 | Hold the UTC timeline still. Point first to **First failure · build 181**, then **Build 182**, then **Set aside** next to login. | “Checkout failed at 09:12. Login refresh first reached customers at 09:22, ten minutes later. Rolling it back wouldn’t address this first failure. Cart restore was present, so that’s the change worth testing.” |
| 1:20–1:45 | In Rovo, submit the prompt below. Show the reply alongside its linked issue key. Pause on the sentence explaining what would change the conclusion. | “The on-call engineer can ask why. The agent cites the team’s release record. If the failed request actually ran on 182, login becomes a possible lead again.” |
| 1:45–2:00 | Highlight the agent’s suggested test and control. Briefly show **Investigation plan**, then scroll to **Regression test**. | “Here’s the next check. Keep the account and book the same. Change just one thing. Does checkout fail only when we restore an existing cart?” |

**Prompt to paste** — replace `BUG-KEY` with your actual issue key.

> Investigate BUG-KEY. In three short bullets, explain which change we can set aside and why, cite the release issue, and say what evidence would reopen that lead. Propose one checkout test and one control.

## Minute 3 · Run the comparison and hand over the result

| Time | Show and do | Suggested narration |
| --- | --- | --- |
| 2:00–2:25 | Switch to the labeled local checkout example. Click **Run checkout example**. Keep the six results on screen. | “I’ll run that experiment against three versions of our example checkout. On 180, both carts work. On 181, the saved cart fails while a new cart still works. On 183, both pass.” |
| 2:25–2:42 | Expand **Inspect results (6)**. Point to `HTTP 500 · CART_ITEM_MISSING` on the affected scenario, then the passing control. | “The failing response tells us what disappeared. The old cart stores the book under a different field. Build 181 can read a new cart, but it loses the item when restoring an old one. The proposed fix handles both.” |
| 2:42–3:00 | Click **Review handoff**, then **Review final text**. Hold on the draft and its synthetic source label. Finish speaking by 2:57. | “Now the next engineer knows which rollback to set aside, which failure we reproduced, and which fix passed this test. I can review that evidence before sharing it on the issue.” |

**If you already have matching public GitHub check runs**, use **Import GitHub evidence** on the live Jira bug in minute three. Rehearse with the three actual commit IDs and narrate the outcomes shown. The local runner above gives you a repeatable recording path today.

## Copy into Jira before recording

**First issue · Checkout production releases**

```text
ShipGuard releases v1
service=checkout
environment=production
baseline=180
coverage=all-traffic
changes=partial
candidate=login-refresh|Refresh checkout after login
candidate=cart-restore|Restore cart at checkout
build=181|2026-12-16T08:50:00Z|2026-12-16T09:22:00Z|cart-restore
build=182|2026-12-16T09:22:00Z|2026-12-16T10:00:00Z|cart-restore,login-refresh
```

**Second issue · Checkout fails after login** — replace `SHOP-77` with the first issue’s actual key. Preserve the blank line after the release key.

```text
HTTP 500 in production
ShipGuard incident v1
service=checkout
environment=production
firstObserved=2026-12-16T09:12:00Z
affectedBuild=181
releaseIssue=SHOP-77

Action: Sign in and open checkout
Condition: Restore a saved cart
Control: Create a fresh cart
Keep constant: Same account and one book
Expected: HTTP 200 with one book
Actual: HTTP 500 while restoring the cart
```

## Check the final cut

Watch once with sound muted. A viewer should be able to read the failure time, the later login rollout, the agent’s source, and the failing saved-cart result beside the passing control. Add captions where those details are hard to follow. If you run long, trim tab switches and loading first. Keep the before-and-after release decision and the six test results.
