import { InfraiClient, issueDeveloperInvoice } from "./invoice_dispatch.js";

const apiKey = process.env.INFRAI_API_KEY;
if (!apiKey) {
  throw new Error("Set INFRAI_API_KEY before running this example.");
}

const result = await issueDeveloperInvoice({
  invoiceNumber: "DEV-2026-0915",
  customerEmail: "chenhua@changba.com",
  customerName: "Northwind Engineering",
  releaseName: "agent-tools 2.4",
  buildEvents: ["release artifact assembled", "diagnostics report included"],
  amountUsd: 128,
}, new InfraiClient(apiKey));

console.log(`Issued ${result.invoiceNumber}; email message ${result.messageId}`);
