import { KeyRound } from "lucide-react";
import { CodeBlock } from "./code-block";
import { PageActions } from "./page-actions";

const payload = `
{
  "id": "evt_8Kd2",
  "type": "invoice.paid",
  "created": "2026-11-12T09:41:00Z",
  "data": {
    "invoice": "INV-1045",
    "customer": "Birch & Co",
    "amount": 198000,
    "currency": "usd"
  }
}`;

const verify = `
import { createHmac, timingSafeEqual } from "node:crypto";

export function isFromKeystone(body, signature) {
  const expected = createHmac("sha256", process.env.WEBHOOK_SECRET)
    .update(body)
    .digest("hex");

  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}`;

const test = `
curl -X POST https://api.example.com/v1/webhooks/test \\
  -H "Authorization: Bearer $API_KEY" \\
  -d "event=invoice.paid"`;

const events = [
  ["invoice.created", "An invoice is saved for the first time"],
  ["invoice.paid", "A customer pays the full amount"],
  ["invoice.overdue", "The due date passes without a payment"],
  ["customer.updated", "Someone changes a customer's details"],
];

export function Article() {
  return (
    <article className="min-w-0">
      <header className="mb-8">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">Webhooks</h1>
          <PageActions />
        </div>
        <p className="mt-2 text-pretty text-muted-foreground">
          Get a message on your server when something happens.
        </p>
      </header>
      <div className="typeset text-pretty">
        <p>
          Webhooks keep other systems up to date without polling the{" "}
          <a href="#">API</a>. Keystone sends a request for each event as it
          happens.
        </p>

        <h2 id="add-an-endpoint">Add an endpoint</h2>
        <p>An endpoint is an address on your server that gets the events.</p>
        <ol>
          <li>
            Open <strong>Settings</strong>, then <strong>Webhooks</strong>, and
            choose <strong>Add endpoint</strong>.
          </li>
          <li>
            Enter the address. It has to start with <code>https://</code>.
          </li>
          <li>Pick the events you want to receive and save.</li>
        </ol>

        <h2 id="events">Events</h2>
        <p>Every event has a type. These are the most common ones:</p>
        <table>
          <thead>
            <tr>
              <th scope="col">Type</th>
              <th scope="col">Sent when</th>
            </tr>
          </thead>
          <tbody>
            {events.map(([type, when]) => (
              <tr key={type}>
                <td>
                  <code>{type}</code>
                </td>
                <td>{when}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3 id="event-body">Event body</h3>
        <p>
          The details are in <code>data</code>, with amounts in cents.
        </p>
        <CodeBlock title="invoice.paid" lang="json">
          {payload}
        </CodeBlock>

        <h2 id="check-the-signature">Check the signature</h2>
        <p>
          Anyone can call your endpoint. Sign the body with your secret and
          compare the result with the <code>Keystone-Signature</code> header.
        </p>
        <CodeBlock title="verify.js" lang="javascript">
          {verify}
        </CodeBlock>
        <div className="alert">
          <KeyRound />
          <div className="alert-title">Keep the secret out of your code</div>
          <div className="alert-description">
            Store it in an environment variable, like in the example.
          </div>
        </div>

        <h2 id="reply-in-time">Reply in time</h2>
        <p>
          Reply with a <code>200</code> status within ten seconds, then do the
          work.
        </p>
        <h3 id="retries">Retries</h3>
        <p>Without a reply, Keystone tries again for three days. This means:</p>
        <ul>
          <li>
            Events can arrive twice. Skip an <code>id</code> you already have.
          </li>
          <li>
            Events can arrive out of order. Sort them by <code>created</code>.
          </li>
        </ul>

        <h2 id="send-a-test-event">Send a test event</h2>
        <p>Send an event to your endpoint to check that everything works.</p>
        <CodeBlock title="Terminal" lang="bash">
          {test}
        </CodeBlock>
      </div>
    </article>
  );
}
