# Match check

**Unofficial. Not affiliated with Pancake.**

Can a tool tell which records are the same person and the same company? Match check is a test you could run on yours. It has made-up records from HubSpot, Stripe, PostHog and an enrichment source, an answer key, and a score for wrong merges and missed matches.

![The matching test on the Holdout set](docs/matching-test.png)

There are three ways to use it:

- **Test:** see how three simple matchers do, case by case, with a reason for each decision.
- **Your results:** download the records, match them with your own tool, and score the answer.
- **Agents:** connect any MCP client and let it take the test.

## Run it

Needs Node 22 or newer. There is no account, API key or paid service.

```
npm install
npm run dev
```

Open http://localhost:5173 (not `127.0.0.1`). The server runs on port 8788.

```
npm test            # scoring, matchers, sign-in and MCP
npm run typecheck
npm run build
npm run score       # prints every score; add a set name and --pairs for details
```

When an agent takes the test, open it in an **empty folder**. Inside this repo it could read the answer key.

## Scores

Every pair of records in a set is scored, for people and companies separately. These are for the Evidence matcher.

| Set | | Right | Wrong merges | Missed | Sent to review | Precision | Recall |
|---|---|---|---|---|---|---|---|
| Practice | People | 9 | 0 | 0 | 5 | 100% | 75% |
| | Companies | 13 | 0 | 0 | 2 | 100% | 93% |
| Fresh, first run | People | 4 | 0 | 4 | 5 | 100% | 36% |
| | Companies | 16 | 1 | 1 | 0 | 94% | 94% |
| Fresh, after fixes | People | 7 | 0 | 0 | 6 | 100% | 64% |
| | Companies | 16 | 0 | 0 | 2 | 100% | 94% |
| **Holdout, only run** | People | 4 | **2** | 3 | 3 | 67% | 44% |
| | Companies | 11 | 0 | 1 | 3 | 100% | 85% |

Practice was used to build the matcher. Fresh was written before the matcher first ran, then used to fix it. Holdout was written after those fixes, scored once, and nothing was changed because of it. The saved output is in [the first Fresh run](server/evals/fresh-first-run.txt) and [the Holdout run](server/evals/holdout-only-run.txt).

People and companies together, compared with the two baselines:

| Set | Matcher | Wrong merges | Missed | Sent to review |
|---|---|---|---|---|
| Practice | Evidence | 0 | 0 | 7 |
| | Name and company | 3 | 16 | 0 |
| | Email only | 12 | 19 | 0 |
| Fresh, after fixes | Evidence | 0 | 0 | 8 |
| | Name and company | 1 | 12 | 0 |
| | Email only | 1 | 21 | 0 |
| Holdout | Evidence | 2 | 4 | 6 |
| | Name and company | 4 | 10 | 0 |
| | Email only | 5 | 14 | 0 |

### What Evidence gets wrong on Holdout

- **Wrong merge:** two different people called Wei Zhang at one company. One record has no email, so nothing showed there were two.
- **Wrong merge:** a shared `bookkeeping@` inbox was treated as a person, because that name is not on the list of shared inboxes.
- **Missed:** Peggy and Margaret Doyle. The nickname is not in the list.
- **Missed:** a name written in Greek. Only Cyrillic is converted.
- **Missed, twice:** a person and a company on a regional subdomain, which counts as a different company.

### Limits

- The cases are few and written by the matcher's author. They show which mistakes happen, not how often they happen in real data.
- The baselines are simple on purpose and are not how Pancake works.
- Sending everything to review would give no wrong merges, so read all the numbers together.
- All names and domains are invented. `gmail.example` stands in for Gmail, so no real address is used.

## How it works

Plain code does the matching, with no language model, so every result can be explained. Evidence settles the strongest links first (same LinkedIn, then same email, then a name at the same company) and sends anything unclear to review. The order of the records never changes the answer.

Agents connect to `http://localhost:8788/mcp` and sign in through the browser. They get three tools: `workspace_get`, `records_list` and `matches_submit`. The answer key is never in the download, the tools or what a matcher is given. Registered clients, hashed tokens and submitted answers are kept in `server/data/state.json`, which is not in git.

To try the sign-in without a real agent, run `npx tsx evals/agent.ts` in `server/` and open the link it prints.
