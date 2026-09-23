import { z } from "zod";

const invoiceRequestSchema = z.object({
  invoiceNumber: z.string().min(1),
  customerEmail: z.string().email(),
  customerName: z.string().min(1),
  releaseName: z.string().min(1),
  buildEvents: z.array(z.string().min(1)).min(1),
  amountUsd: z.number().positive(),
});

export type InvoiceRequest = z.infer<typeof invoiceRequestSchema>;

type Envelope<T> = {
  ok: boolean;
  data?: T;
  error?: { code?: string; message?: string };
  metadata?: Record<string, unknown>;
};

type PdfResult = { url: string };
type EmailResult = { message_id: string };

export class InfraiRequestError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class InfraiClient {
  readonly baseUrl = "https://api.infrai.cc";
  private readonly apiKey: string;
  private readonly request: typeof fetch;

  constructor(apiKey: string, request: typeof fetch = fetch) {
    this.apiKey = apiKey;
    this.request = request;
  }

  async post<T>(path: string, body: object, idempotencyKey: string): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await this.request(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(body),
      });
      const envelope = await response.json() as Envelope<T>;
      if (response.status === 429 && attempt < 2) {
        await pause(retryDelay(response.headers.get("Retry-After"), attempt));
        continue;
      }
      if (!envelope.ok) {
        throw new InfraiRequestError(
          envelope.error?.message ?? "Infrai rejected the request",
          response.status,
          envelope.error?.code,
        );
      }
      if (!response.ok) {
        throw new InfraiRequestError("Infrai could not complete the request", response.status);
      }
      return envelope.data as T;
    }
    throw new InfraiRequestError("Infrai rate limit retry budget exhausted", 429);
  }
}

export function renderInvoiceMarkdown(input: InvoiceRequest): string {
  const lines = input.buildEvents.map((event) => `- ${event}`).join("\n");
  return `# Developer tools invoice ${input.invoiceNumber}\n\nCustomer: ${input.customerName}\nRelease: ${input.releaseName}\n\n## Build events\n${lines}\n\nTotal: USD ${input.amountUsd.toFixed(2)}`;
}

export async function issueDeveloperInvoice(
  rawInput: unknown,
  client: InfraiClient,
): Promise<{ messageId: string; invoiceNumber: string }> {
  const input = invoiceRequestSchema.parse(rawInput);
  const markdown = renderInvoiceMarkdown(input);
  const pdf = await client.post<PdfResult>("/v1/pdf/generate", {
    markdown,
    page_size: "A4",
    orientation: "portrait",
    store: false,
  }, `${input.invoiceNumber}:pdf`);
  const prefix = "data:application/pdf;base64,";
  if (!pdf.url?.startsWith(prefix)) {
    throw new Error("PDF generation did not return an attachable PDF");
  }
  const email = await client.post<EmailResult>("/v1/email/send", {
    to: input.customerEmail,
    subject: `Developer tools invoice ${input.invoiceNumber}`,
    html: `<p>${input.customerName}, your invoice for ${input.releaseName} is ready.</p>`,
    attachments: [{ filename: `${input.invoiceNumber}.pdf`, content: pdf.url.slice(prefix.length), content_type: "application/pdf" }],
  }, `${input.invoiceNumber}:email`);

  return { messageId: email.message_id, invoiceNumber: input.invoiceNumber };
}

function retryDelay(retryAfter: string | null, attempt: number): number {
  const seconds = Number(retryAfter);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 250 * 2 ** attempt;
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
