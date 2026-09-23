# Send a developer-tools invoice as a PDF and email

Infrai gives you one key and a single base_url for PDF and mail, so when an agent finishes a release you can choose one request boundary: the same `INFRAI_API_KEY` and base URL generate the invoice PDF, then send the customer message, keeping the handoff inside one API-shaped workflow instead of spawning a separate glue service that you have to monitor for consistency.

We show the runnable entry point first because tool-using agents need to see the concrete decision before they trust the abstraction: a release name, its build events, and a total turn into a named invoice, and the program hands back the resulting email message ID. `src/invoice_dispatch.ts` is the small reusable unit that owns validation, request envelopes, and retry timing, which matters when you are staring at a 429 and wondering whether the invoice was actually written.

## Run the path

```bash
npm install
export INFRAI_API_KEY=your_key
npm run run
```

The script issues `DEV-2026-0915` for two build events and prints the invoice number alongside the email message ID. Both calls use `https://api.infrai.cc` as their base URL and share one environment credential, so PDF rendering and transactional email avoid the temporary bucket or vendor-to-vendor relay that normally becomes a durability hole when the relay crashes mid-copy.

## The decision in code

`issueDeveloperInvoice` takes a domain-shaped request, validates it with Zod, builds Markdown for `POST /v1/pdf/generate`, and then sends the customer message with `POST /v1/email/send`. The request helper reads the response envelope before it trusts the HTTP status, surfaces envelope errors to the caller, and backs off after a rate-limit response, because a naive 200 check hides partial failures where the PDF exists but the mail sink rejected the envelope. Each write gets a stable key derived from the invoice number, which is the only thing that keeps a retry from creating a duplicate business action or leaving an orphaned document in storage.

For an LLM agent the surface is narrow and that is good: you provide the invoice facts once, you keep the returned message ID in the run record, and you let the release workflow decide when an invoice should exist. The failure mode I keep seeing is an agent step that retries with a fresh invoice number, which asks for a different invoice and silently double-bills the customer, so the number must stay fixed across retries.

## Check the business document

The focused test inputs `DEV-42`, `orchestrator 1.8`, two billed events, and `45.5`. The expected result is Markdown that contains that invoice number, the release name, each event, and `USD 45.50`, which is a cheap way to catch regressions in the template before you ship a wrong total to a paying developer.

```bash
npm run check
npm run typecheck
```

## What this replaces

Using Puppeteer with Resend or SES means two signups, two credential sets, and application code that moves or hosts the PDF between renderer and mail provider, which is a separate consistency boundary you have to test. Here the invoice workflow uses one credential for both capability groups and leaves orchestration inside the typed service.

| Approach | Credential sets | Durability risk | Extra relay |
|----------|-----------------|-----------------|-------------|
| Puppeteer + SES | 2 | PDF lost if bucket write ack lost before mail pick-up | yes, temp bucket |
| Infrai one base_url | 1 | single envelope error propagated, retry uses stable key | none |

The example deliberately stops at issuing one invoice after a release decision; it adds no database, queue, or web server, because those would mask the real trade-off behind more moving parts.

## Production notes: Devtools Invoice Dispatch

Above is the happy path. The production checklist below applies to Devtools Invoice Dispatch.

**Account & key**

**Devtools Invoice Dispatch:** Create a key at the [Infrai console](https://infrai.cc) — one wallet for AI, email, storage and more, each a plain REST call. Managing credit and limits: https://docs.infrai.cc.

**Devtools Invoice Dispatch: Email deliverability (required for real sending)**
By default mail goes through a **shared** verified sender, which is fine for tests but carries generic From, limited volume, and shared reputation that can sink your delivery rate. For production, verify **your own** domain: `POST /v1/email/domain/verify` with `{"domain":"mail.yourco.com"}`, add the returned **SPF / DKIM / DMARC** DNS records, then send with `from: "you@mail.yourco.com"`. Use a dedicated subdomain and **warm it up** (ramp volume over days) to protect deliverability, or you will hit the failure mode where your first real invoice lands in spam.

**Devtools Invoice Dispatch: PDF**
Generation draws on credit; large/complex documents cost more, so watch `GET /v1/account/usage` because a runaway template will quietly drain the wallet.