const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Pospo } = require("../dist/nodes/Pospo/Pospo.node.js");
const { PospoTrigger } = require("../dist/nodes/Pospo/PospoTrigger.node.js");
function fixture(fields) {
  const calls = [];
  const state = {};
  return {
    getCredentials: async () => ({}),
    calls,
    state,
    getWorkflow: () => ({ id: "test" }),
    getNode: () => ({ name: "Pospo" }),
    getInputData: () => [{}],
    getNodeParameter: (key) => fields[key] ?? "",
    continueOnFail: () => false,
    getWorkflowStaticData: () => state,
    getMode: () => "trigger",
    helpers: {
      httpRequestWithAuthentication: async (name, req) => {
        assert.equal(name, "pospoApi");
        calls.push(req);
        return { data: { items: [], nextCursor: "checkpoint" } };
      },
    },
  };
}
test("maps a private row without delivery or approval", async () => {
  const ctx = fixture({
    operation: "save",
    channelId: "channel",
    rowId: "R17",
    rowVersion: 1,
    currentVersion: 0,
    text: "example",
    operationKey: "same",
  });
  await new Pospo().execute.call(ctx);
  assert.equal(ctx.calls[0].url, "https://pospo.ai/api/v1/workflow-records");
  assert.equal(ctx.calls[0].body.post.content.text, "example");
  assert.equal(ctx.calls[0].body.post.delivery, undefined);
  assert.equal(ctx.calls[0].headers["Idempotency-Key"], "same");
});
test("blocks unconfirmed schedule and approval", async () => {
  for (const operation of ["schedule", "approve"]) {
    const ctx = fixture({ operation });
    await assert.rejects(new Pospo().execute.call(ctx));
    assert.equal(ctx.calls.length, 0);
  }
});
test("polling advances the watermark on empty pages", async () => {
  const ctx = fixture({ event: "target.status_changed" });
  await new PospoTrigger().poll.call(ctx);
  await new PospoTrigger().poll.call(ctx);
  assert.equal(ctx.calls[1].qs.cursor, "checkpoint");
});
test("report retains filters and accepts the previous page cursor", async () => {
  const filters = {
    channelId: "my-channel",
    from: "2026-12-01T00:00:00.000Z",
    to: "2026-12-08T00:00:00.000Z",
    cursor: "previous",
  };
  const ctx = fixture({ operation: "report", ...filters });
  const [[row]] = await new Pospo().execute.call(ctx);
  assert.deepEqual(ctx.calls[0].qs, filters);
  assert.equal(row.json.nextCursor, "checkpoint");
  const first = fixture({ operation: "report" });
  await new Pospo().execute.call(first);
  assert.deepEqual(first.calls[0].qs, {});
});

const { NodeHelpers } = require("n8n-workflow");

function parameters(version, values) {
  const description = new Pospo().description;
  const node = {
    type: "n8n-nodes-pospo.pospo",
    typeVersion: version,
    parameters: values,
  };
  return NodeHelpers.getNodeParameters(
    description.properties,
    values,
    true,
    false,
    node,
    description,
  );
}

test("new nodes group optional fields and keep required row versions and confirmation", () => {
  const desc = new Pospo().description;
  assert.deepEqual(desc.version, [1, 1.1, 2]);
  assert.equal(desc.defaultVersion, 2);
  for (const operation of ["report", "preflight", "save", "schedule"]) {
    const visible = desc.properties.filter((p) =>
      NodeHelpers.displayParameter(
        { operation },
        p,
        { typeVersion: 1.1 },
        desc,
      ),
    );
    for (const field of visible) {
      if (field.name !== "operation" && field.type !== "collection")
        assert.equal(field.required, true, field.name);
    }
    const names = visible
      .find((p) => p.type === "collection")
      ?.options.map((p) => p.name)
      .sort();
    if (operation === "report")
      assert.deepEqual(names, ["channelId", "cursor", "from", "to"]);
    else if (operation === "schedule")
      assert.equal(visible.find((p) => p.name === "confirmed").default, false);
    else assert.deepEqual(names, ["assetId", "text"]);
  }
});

test("n8n preserves original workflows and emits the same requests for grouped inputs", async () => {
  for (const [base, extra] of [
    [
      { operation: "report" },
      {
        channelId: "report",
        from: "2026-09-03T12:00:00Z",
        to: "2026-09-04T12:00:00Z",
        cursor: "a+b",
      },
    ],
    [
      {
        operation: "save",
        channelId: "test",
        rowId: "R17",
        rowVersion: 1,
        currentVersion: 0,
        operationKey: "r17-v1-save",
      },
      { text: "Example", assetId: "image" },
    ],
    ...["me", "channels", "plans"].map((operation) => [{ operation }, {}]),
    [{ operation: "post", postId: "p" }, {}],
    [{ operation: "review", reviewId: "r" }, {}],
    ...["delivery", "insights"].map((operation) => [
      { operation, targetId: "t" },
      {},
    ]),
    [
      {
        operation: "copy",
        postId: "p",
        targetId: "t",
        version: 1,
        operationKey: "op",
      },
      {},
    ],
    ...["submit", "schedule"].map((operation) => [
      {
        operation,
        postId: "p",
        version: 1,
        scheduledAt: "2031-03-01T15:00:00Z",
        operationKey: "op",
        confirmed: true,
      },
      {},
    ]),
    [{ operation: "slots", channelId: "test" }, {}],
    [{ operation: "slots", channelId: "test" }, { format: "image_post" }],
    [{ operation: "preflight", channelId: "test" }, { text: "Text only" }],
  ]) {
    const old = fixture(parameters(1, { ...base, ...extra }));
    old.getNode = () => ({ name: "Pospo", typeVersion: 1 });
    const current = fixture(
      parameters(1.1, { ...base, additionalFields: extra }),
    );
    current.getNode = () => ({ name: "Pospo", typeVersion: 1.1 });
    await new Pospo().execute.call(old);
    await new Pospo().execute.call(current);
    assert.deepEqual(current.calls, old.calls);
    if (base.operation === "slots")
      assert.deepEqual(old.calls[0].qs, extra.format ? extra : undefined);
    if (base.operation === "report")
      assert.deepEqual(current.calls[0].qs, extra);
    if (base.operation === "save") {
      assert.deepEqual(current.calls[0].body.post.content, {
        text: "Example",
        assetIds: ["image"],
      });
      assert.equal(current.calls[0].body.postVersion, 0);
      assert.equal(current.calls[0].body.sourceVersion, 1);
    }
    if (base.operation === "preflight")
      assert.equal(current.calls[0].body.content.text, "Text only");
  }
});

test("new reports can omit all filters and schedules still require explicit confirmation", async () => {
  const ctx = fixture(parameters(1.1, { operation: "report" }));
  ctx.getNode = () => ({ name: "Pospo", typeVersion: 1.1 });
  await new Pospo().execute.call(ctx);
  assert.deepEqual(ctx.calls[0].qs, {});
  for (const confirmed of [false, "true", true]) {
    const send = fixture({
      operation: "schedule",
      confirmed,
      postId: "p",
      version: 1,
      scheduledAt: "2031-01-01T00:00:00Z",
      operationKey: "k",
    });
    send.getNode = ctx.getNode;
    const result = new Pospo().execute.call(send);
    if (confirmed === true) {
      await result;
      assert.equal(send.calls[0].body.action, "deliver");
    } else {
      await assert.rejects(result);
      assert.equal(send.calls.length, 0);
    }
  }
});

test("the README handoff submits the saved post version exactly once", async () => {
  const record = { id: "record", postId: "post", version: 3, sourceVersion: 1 };
  const review = { postId: "post", reviewGroupId: "group" };
  const requests = [];
  async function step(fields, data) {
    const ctx = fixture(parameters(1.1, fields));
    ctx.getNode = () => ({ name: "Pospo", typeVersion: 1.1 });
    ctx.helpers.httpRequestWithAuthentication = async (name, req) => {
      assert.equal(name, "pospoApi");
      requests.push(req);
      return { data };
    };
    const [[item]] = await new Pospo().execute.call(ctx);
    return item.json;
  }
  const saved = await step(
    {
      operation: "save",
      channelId: "editorial",
      rowId: "R17",
      rowVersion: 1,
      currentVersion: 0,
      additionalFields: { text: "Our spring reading list is ready." },
      operationKey: "newsletter-r17-v1-save",
    },
    record,
  );
  const scheduledAt = "2031-03-01T15:00:00Z";
  const result = await step(
    {
      operation: "submit",
      postId: saved.postId,
      version: saved.version,
      scheduledAt,
      operationKey: "newsletter-r17-v1-submit",
    },
    review,
  );
  assert.deepEqual(result, review);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].body.post.destinations[0].format, "text_post");
  assert.equal(
    requests[0].body.post.content.text,
    "Our spring reading list is ready.",
  );
  assert.equal(requests[1].url, "https://pospo.ai/api/v1/posts/post/delivery");
  assert.equal(
    requests[1].headers["Idempotency-Key"],
    "newsletter-r17-v1-submit",
  );
  assert.deepEqual(requests[1].body, {
    action: "submit",
    inputMode: "destinations",
    version: 3,
    intent: "schedule",
    scheduledAt,
  });
});

test("credentials keep the API key required and trim optional workspace pins", () => {
  const { PospoApi } = require("../dist/credentials/PospoApi.credentials.js");
  const api = new PospoApi();
  assert.equal(
    api.properties.find((p) => p.name === "workspaceId").required,
    false,
  );
  assert.equal(api.properties.find((p) => p.name === "apiKey").required, true);
  assert.equal(
    api.authenticate.properties.headers["X-Pospo-Workspace-Id"],
    "={{$credentials.workspaceId ? $credentials.workspaceId.trim() : ''}}",
  );
  assert.equal(api.test.request.url, "/me");
});

for (const [statusCode, code] of [
  [401, "unauthorized"],
  [403, "workspace_mismatch"],
  [409, "version_conflict"],
  [429, "rate_limit"],
]) {
  test(`sanitizes ${statusCode} for thrown and continued errors`, async () => {
    const ctx = fixture({ operation: "me" });
    const body = {
      error: {
        code,
        message: "Rejected Bearer SECRET pospo_key_PRIVATE apiKey=HIDDEN",
        requestId: "req_123",
      },
    };
    ctx.helpers.httpRequestWithAuthentication = async () => {
      if (statusCode === 401) throw { statusCode, error: JSON.stringify(body) };
      if (statusCode === 403) throw { httpCode: "403", cause: { error: body } };
      if (statusCode === 429) throw { response: { status: 429, body } };
      throw { response: { status: statusCode, data: body } };
    };
    const message = `Pospo API ${statusCode} (${code}) Rejected [redacted] [redacted] apiKey=[redacted] [requestId: req_123]`;
    await assert.rejects(new Pospo().execute.call(ctx), { message });
    ctx.continueOnFail = () => true;
    const [[item]] = await new Pospo().execute.call(ctx);
    assert.deepEqual(item, {
      json: { error: message, statusCode, code, requestId: "req_123" },
      pairedItem: { item: 0 },
    });
  });
}

test("does not expose a raw transport error", async () => {
  const ctx = fixture({ operation: "me" });
  ctx.helpers.httpRequestWithAuthentication = async () => {
    throw new Error("private request headers");
  };
  await assert.rejects(new Pospo().execute.call(ctx), {
    message:
      "Check the connection, resource and current version before retrying",
  });
});

test("reads n8n NodeApiError envelopes without exposing transport headers", async () => {
  const { NodeApiError } = require("n8n-workflow");
  const ctx = fixture({ operation: "me" });
  ctx.continueOnFail = () => true;
  ctx.helpers.httpRequestWithAuthentication = async () => {
    throw new NodeApiError(ctx.getNode(), {
      statusCode: 503,
      headers: { Authorization: "Bearer PRIVATE" },
      error: {
        error: { code: "unavailable", message: "Try again" },
        requestId: "req_503",
      },
    });
  };
  const [[item]] = await new Pospo().execute.call(ctx);
  assert.deepEqual(item.json, {
    error: "Pospo API 503 (unavailable) Try again [requestId: req_503]",
    statusCode: 503,
    code: "unavailable",
    requestId: "req_503",
  });
});
