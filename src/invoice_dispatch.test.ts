import assert from "node:assert/strict";
import test from "node:test";
import { renderInvoiceMarkdown } from "./invoice_dispatch.js";

test("invoice document preserves the release and every billed build event", () => {
  const invoice = renderInvoiceMarkdown({
    invoiceNumber: "DEV-42",
    customerEmail: "buyer@example.com",
    customerName: "Aperture Devtools",
    releaseName: "orchestrator 1.8",
    buildEvents: ["two release builds", "one diagnostics export"],
    amountUsd: 45.5,
  });

  assert.match(invoice, /Developer tools invoice DEV-42/);
  assert.match(invoice, /Release: orchestrator 1.8/);
  assert.match(invoice, /- two release builds/);
  assert.match(invoice, /Total: USD 45.50/);
});
