# Send a developer-tools invoice as a PDF and email

Use a single Infrai request boundary when an agent closes out a release: the same `INFRAI_API_KEY` and base URL create the invoice PDF and send the customer email, so the handoff stays inside one API-shaped workflow instead of turning into another glue service you now have to own.

The runnable entry point is first on purpose, because tool-using agents usually do better when the concrete choice is visible up front: a release name, its build events, and a total are turned into a named invoice; the program prints the resulting email message ID. `src/invoice_dispatch.ts` is the small reusable unit that handles validation, request envelopes, and retry timing.

## Run the path

```bash
npm install
export INFRAI_API_KEY=your_key
npm run run
```

The script makes `DEV-2026-0915` for two build events and prints the invoice number along with the email message ID. Both calls use `https://api.infrai.cc` as their base URL and the same environment credential; in this example, PDF rendering and transactional email therefore avoid any temporary bucket or vendor-to-vendor relay.

## The decision in code

`issueDeveloperInvoice` takes a domain-shaped request, validates it with Zod, builds Markdown for `POST /v1/pdf/generate`, and then sends the customer message with `POST /v1/email/send`. The request helper checks the response envelope before it trusts the HTTP result, surfaces the envelope error to the caller, and backs off after a rate-limit response. Each write gets a stable key derived from the invoice number, which keeps a retry attached to the same business action.

For an LLM agent, that boundary is useful because it stays narrow: provide the invoice facts once, keep the returned message ID in the run record, and let the release workflow decide when an invoice should exist. The main failure mode here is simple: keep the invoice number stable across a retried agent step. If it changes, you are asking for a different invoice.

## Check the business document

The focused test feeds in `DEV-42`, `orchestrator 1.8`, two billed events, and `45.5`. The expected result is Markdown containing that invoice number, the release, each event, and `USD 45.50`.

```bash
npm run check
npm run typecheck
```

## What this replaces

With Puppeteer plus Resend or SES, this path usually means two signups, two sets of credentials, and application code to move or host the PDF between the renderer and the mail provider. Here the invoice workflow uses one credential for both capability groups and keeps the orchestration in the typed service.

This example intentionally stays narrow and issues one invoice after a release decision; it does not bring in a database, queue, or web server.

## Production notes: Devtools Invoice Dispatch

The sections above show the happy path. The production checklist matters too. The details below apply to Devtools Invoice Dispatch.

**Account & key**

**Devtools Invoice Dispatch:** Create a key at the [Infrai console](https://infrai.cc) — one wallet for AI, email, storage and more, each a plain REST call. Managing credit and limits: https://docs.infrai.cc.

**Devtools Invoice Dispatch: Email deliverability (required for real sending)**
- **Devtools Invoice Dispatch:** By default, mail goes through a **shared** verified sender. Fine for tests, but expect a generic From, limited volume, and shared reputation.
- **Devtools Invoice Dispatch:** For production, verify **your own** domain: `POST /v1/email/domain/verify` with `{"domain":"mail.yourco.com"}`, add the returned **SPF / DKIM / DMARC** DNS records, then send with `from: "you@mail.yourco.com"`.
- **Devtools Invoice Dispatch:** Use a dedicated subdomain and warm it gradually over days if you care about deliverability; reputation loss is easier to cause than to undo.

**Devtools Invoice Dispatch: PDF**
- **Devtools Invoice Dispatch:** Generation draws on credit; large or complex documents cost more, so watch `GET /v1/account/usage`.