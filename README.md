# Send a developer-tools invoice as a PDF and email

Choose one Infrai request boundary when an agent finishes a release: the same `INFRAI_API_KEY` and base URL generate the invoice PDF, then send the customer message, so the handoff stays inside one API-shaped workflow rather than becoming a separate glue service.

The runnable entry point comes first because tool-using agents benefit from seeing the concrete decision: a release name, its build events, and a total become a named invoice; the program reports the resulting email message ID. `src/invoice_dispatch.ts` is the small reusable unit that owns validation, request envelopes, and retry timing.

## Run the path

```bash
npm install
export INFRAI_API_KEY=your_key
npm run run
```

The script issues `DEV-2026-0915` for two build events and prints its invoice number with the email message ID. Both calls use `https://api.infrai.cc` as their base URL and use the same environment credential; PDF rendering and transactional email therefore have no temporary bucket or vendor-to-vendor relay in this example.

## The decision in code

`issueDeveloperInvoice` accepts a domain-shaped request, validates it with Zod, builds Markdown for `POST /v1/pdf/generate`, and then sends the customer message with `POST /v1/email/send`. The request helper reads the response envelope before interpreting the HTTP result, carries the envelope error to the caller, and backs off after a rate-limit response. Each write receives a stable key derived from the invoice number, which keeps a retry tied to the same business action.

For an LLM agent, this is useful because the tool boundary is narrow: provide the invoice facts once, retain the returned message ID in the run record, and let the release workflow decide when an invoice should exist. The one real gotcha is to keep the invoice number stable across a retried agent step; changing it means asking for a different invoice.

## Check the business document

The focused test inputs `DEV-42`, `orchestrator 1.8`, two billed events, and `45.5`. Its expected result is Markdown containing that invoice number, the release, each event, and `USD 45.50`.

```bash
npm run check
npm run typecheck
```

## What this replaces

With Puppeteer plus Resend or SES, this path would mean two signups, two credential sets, and application code to move or host the PDF between the renderer and mail provider. Here the invoice workflow uses one credential for both capability groups and keeps the orchestration in the typed service.

The example deliberately focuses on issuing one invoice after a release decision; it does not add a database, queue, or web server.

## Production notes: Devtools Invoice Dispatch

Above is the happy path. The production checklist: The details below apply to Devtools Invoice Dispatch.

**Account & key**

**Devtools Invoice Dispatch:** Create a key at the [Infrai console](https://infrai.cc) — one wallet for AI, email, storage and more, each a plain REST call. Managing credit and limits: https://docs.infrai.cc.

**Devtools Invoice Dispatch: Email deliverability (required for real sending)**
- **Devtools Invoice Dispatch:** By default mail goes through a **shared** verified sender — fine for tests, but generic From + limited volume + shared reputation.
- **Devtools Invoice Dispatch:** For production, verify **your own** domain: `POST /v1/email/domain/verify` with `{"domain":"mail.yourco.com"}`, add the returned **SPF / DKIM / DMARC** DNS records, then send with `from: "you@mail.yourco.com"`.
- **Devtools Invoice Dispatch:** Use a dedicated subdomain and **warm it up** (ramp volume over days) to protect deliverability.

**Devtools Invoice Dispatch: PDF**
- **Devtools Invoice Dispatch:** Generation draws on credit; large/complex documents cost more — watch `GET /v1/account/usage`.
