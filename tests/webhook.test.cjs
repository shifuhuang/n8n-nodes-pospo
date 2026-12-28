const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHmac } = require("node:crypto");
const {
  PospoWebhookTrigger,
} = require("../dist/nodes/Pospo/PospoWebhookTrigger.node.js");
const trigger = new PospoWebhookTrigger();
const hooks = trigger.webhookMethods.default;
function fixture(mode = "manual") {
  const state = {},
    calls = [],
    responses = [],
    codes = [];
  const values = {
    mode,
    signingSecret: "fixture",
    nextSigningSecret: "rotated",
    eventTypes: ["review.status_changed"],
    channelIds: "A, B",
    authentication: "oAuth2",
  };
  const ctx = {
    getWorkflowStaticData: () => state,
    getNodeParameter: (k) => values[k],
    getNode: () => ({ id: "node", name: "Fixture" }),
    getWorkflow: () => ({ id: "flow" }),
    getNodeWebhookUrl: () => "https://example.org/inbound",
    getCredentials: async () => ({}),
    getResponseObject: () => ({
      status: (code) => ({
        send() {
          codes.push(code);
        },
      }),
    }),
    helpers: {
      async httpRequestWithAuthentication(name, req) {
        calls.push({ name, ...req });
        const data = responses.shift();
        if (data instanceof Error) throw data;
        return { data };
      },
    },
  };
  async function send({
    id = "evt",
    type = "review.status_changed",
    subjectId = "sub",
    key = "fixture",
    next,
    skew = 0,
    change = () => {},
  } = {}) {
    const payload = { id, type, subjectId, status: "例" };
    const rawBody = Buffer.from(JSON.stringify(payload, null, 2));
    const ts = String(Math.floor(Date.now() / 1000) + skew);
    const sign = (k) =>
      "v1=" +
      createHmac("sha256", k)
        .update(ts + ".")
        .update(rawBody)
        .digest("hex");
    const req = {
      rawBody,
      headers: {
        "X-Pospo-Event-Id": id,
        "x-pospo-timestamp": ts,
        "X-Pospo-Signature": sign(key),
        ...(next ? { "x-pospo-signature-next": sign(next) } : {}),
      },
    };
    change(req);
    ctx.getRequestObject = () => req;
    return trigger.webhook.call(ctx);
  }
  return { ctx, send, state, codes, values, calls, responses };
}
test("valid exact UTF-8 bytes, string raw body and rotation combinations", async () => {
  for (const params of [
    {},
    { key: "rotated" },
    { key: "old", next: "rotated" },
    { key: "old", next: "fixture" },
    { change: (r) => (r.rawBody = r.rawBody.toString()) },
  ]) {
    const f = fixture();
    const result = await f.send(params);
    assert.equal(result.workflowData[0][0].json.status, "例");
    assert.equal(f.calls.length, 0);
  }
});
test("reject missing, expired, tampered, malformed or rebound deliveries", async () => {
  for (const args of [
    { skew: -301 },
    { skew: 302 },
    { key: "wrong" },
    { change: (r) => delete r.rawBody },
    {
      change: (r) => (r.rawBody = Buffer.concat([r.rawBody, Buffer.from(" ")])),
    },
    { change: (r) => (r.headers["X-Pospo-Event-Id"] = "other") },
    { change: (r) => (r.headers["X-Pospo-Signature"] = "v1=ab") },
    ...["X-Pospo-Event-Id", "x-pospo-timestamp", "X-Pospo-Signature"].map(
      (h) => ({ change: (r) => delete r.headers[h] }),
    ),
  ]) {
    const f = fixture();
    assert.deepEqual(await f.send(args), { noWebhookResponse: true });
    assert.ok([401, 403].includes(f.codes[0]));
    assert.deepEqual(f.state, {});
  }
});
test("both probe types return 204 and no downstream item in manual mode", async () => {
  const f = fixture();
  for (const type of ["test", "webhook.test"])
    assert.deepEqual(await f.send({ type }), { noWebhookResponse: true });
  assert.deepEqual(f.codes, [204, 204]);
  assert.equal(f.calls.length, 0);
});
test("duplicate suppression keeps only the last 500 events", async () => {
  const f = fixture();
  await f.send();
  assert.deepEqual(await f.send(), { noWebhookResponse: true });
  assert.deepEqual(f.codes, [200]);
  for (let i = 0; i < 501; i++) await f.send({ id: String(i) });
  assert.equal(f.state.recent.length, 500);
  assert.equal(f.state.recent[0], "1");
});
test("manage a pending receiver, acknowledge before checking the tested version, confirm and revoke", async () => {
  const f = fixture("managed");
  const pending = { state: "pending", id: "sub", version: 1 };
  f.responses.push(
    { ...pending, signingKey: "fixture" },
    pending,
    pending,
    { ...pending, tested: true, version: 2 },
    { ...pending, state: "active", version: 3 },
    { state: "revoked" },
  );
  assert.equal(await hooks.checkExists.call(f.ctx), false);
  await hooks.create.call(f.ctx);
  assert.deepEqual(f.calls[0].body, {
    url: "https://example.org/inbound",
    name: "Fixture",
    instance: "flow-node",
    events: ["review.status_changed"],
    channels: ["A", "B"],
  });
  assert.equal(f.calls[0].name, "pospoOAuth2Api");
  assert.equal(await hooks.checkExists.call(f.ctx), true);
  await f.send({ type: "test", subjectId: "wrong" });
  assert.deepEqual(f.codes, [403]);
  const request = f.ctx.helpers.httpRequestWithAuthentication;
  f.ctx.helpers.httpRequestWithAuthentication = async (...args) => {
    assert.equal(f.codes.at(-1), 204);
    return request(...args);
  };
  assert.deepEqual(await f.send({ type: "test" }), { noWebhookResponse: true });
  assert.deepEqual(f.calls.at(-1).body, { version: 2 });
  assert.match(f.calls.at(-1).url, /sub\/confirm$/);
  assert.equal(f.state.status, "active");
  assert.equal(f.state.version, 3);
  await hooks.delete.call(f.ctx);
  assert.equal(f.calls.at(-1).method, "DELETE");
  assert.deepEqual(f.state, {});
  for (const c of f.calls.filter((c) => c.method))
    assert.ok(c.headers["Idempotency-Key"]);
});
test("manual lifecycle never calls Pospo and 404 is the only ignored revoke failure", async () => {
  const manual = fixture();
  for (const hook of Object.values(hooks)) await hook.call(manual.ctx);
  assert.equal(manual.calls.length, 0);
  const f = fixture("managed");
  f.state.subscriptionId = "sub";
  f.values.authentication = "apiKey";
  f.responses.push(
    ...[403, 404].map((statusCode) =>
      Object.assign(new Error(), { statusCode }),
    ),
  );
  await assert.rejects(hooks.delete.call(f.ctx));
  assert.equal(f.state.subscriptionId, "sub");
  await hooks.delete.call(f.ctx);
  assert.deepEqual(f.state, {});
  assert.equal(f.calls[0].name, "pospoApi");
});
