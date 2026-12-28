const { test } = require("node:test");
const assert = require("node:assert/strict");
const { NodeHelpers } = require("n8n-workflow");
const { Pospo } = require("../dist/nodes/Pospo/Pospo.node.js");
const { PospoTrigger } = require("../dist/nodes/Pospo/PospoTrigger.node.js");
const {
  PospoOAuth2Api,
} = require("../dist/credentials/PospoOAuth2Api.credentials.js");
const node = new Pospo();
const base = "https://pospo.ai/api/v1/";
const time = "2031-02-03T14:00:00Z";
const common = {
  creation: { kind: "media", input: { capability: "text-to-image" } },
  quoteId: "q",
  quotedCredits: 5,
  maxCredits: 6,
  creationId: "job",
  attemptId: "attempt",
  platform: "threads",
  inviteId: "invite",
  channelIds: ["A", "B"],
  channelId: "A",
  assetId: "a",
  importId: "i",
  jobId: "j",
  postId: "p",
  targetId: "t",
  planId: "l",
  reviewId: "r",
  version: 3,
  operationKey: "key",
  rowId: "row",
  rowVersion: 2,
  currentVersion: 1,
  namespace: "sheet",
  text: "sample",
  scheduledAt: time,
  confirmed: true,
  body: "note",
  url: "https://example.org/a.jpg",
  items: [
    {
      id: "1",
      post: {
        delivery: { action: "submit", intent: "schedule", scheduledAt: time },
      },
    },
  ],
};
function fixture(
  action,
  values = {},
  tool = false,
  responses = [],
  credentials = {},
) {
  const [resource, operation] = action.split(".");
  const params = { ...common, resource, operation, ...values };
  const calls = [],
    puts = [];
  const ctx = {
    getNode: () => ({
      type: tool ? "pospoTool" : "pospo",
      name: "fixture",
      typeVersion: 2,
      parameters: params,
    }),
    getCredentials: async () => credentials,
    getWorkflow: () => ({ id: "wf" }),
    getExecutionId: () => "exec",
    getNodeParameter: (k, i, f) => params[k] ?? f,
    getCurrentNodeParameter: (k) => params[k],
    getInputData: () => [{}],
    continueOnFail: () => false,
    helpers: {
      async httpRequestWithAuthentication(name, req) {
        calls.push({ ...req, name });
        return {
          data: responses.shift() ?? {
            id: "x",
            items: [{ id: "a", utc: time }],
          },
        };
      },
      assertBinaryData: (i, name) => {
        assert.equal(name, "data");
        return { fileName: "clip.mp4", mimeType: "video/mp4" };
      },
      getBinaryDataBuffer: async () => Buffer.from("abcdef"),
      httpRequest: async (req) => {
        puts.push(req);
        return { headers: { etag: "part" + puts.length } };
      },
    },
  };
  return {
    ctx,
    calls,
    puts,
    run: async () => (await node.execute.call(ctx))[0].map((x) => x.json),
  };
}
const operations = {
  "brandKit.get": "brand-kit",
  "creation.listOptions": "creation-options",
  "creation.quote": "POST creation-quotes",
  "creation.start": "POST creations",
  "creation.getStatus": "creations/job",
  "delivery.retry": "POST targets/t/retry/attempt",
  "delivery.reconcile": "POST targets/t/reconcile/attempt",
  "insights.getChannel": "channels/A/insights",
  "clientConnect.createInvite": "POST channel-connections/invites",
  "clientConnect.getInvite": "channel-connections/invites/invite",
  "account.me": "me",
  "channel.list": "channels",
  "channel.getOptions": "channels/A/options",
  "channel.suggestTimes": "channels/A/suggested-slots",
  "asset.list": "assets",
  "asset.get": "assets/a",
  "asset.getImportStatus": "assets/imports/i",
  "asset.importUrl": "POST assets/import",
  "asset.uploadBinary": "POST assets/uploads",
  "post.create": "POST posts",
  "post.upsertSource": "POST workflow-records",
  "post.preflight": "POST posts/preflight",
  "post.get": "posts/p",
  "post.list": "posts",
  "post.update": "PATCH posts/p",
  "post.submit": "POST posts/p/delivery",
  "post.schedule": "POST posts/p/delivery",
  "post.copy": "POST posts/p/duplicate",
  "post.batchSchedule": "POST posts/batch/jobs",
  "post.getBatchJob": "posts/batch/jobs/j",
  "review.list": "reviews",
  "review.get": "reviews/r",
  "review.addComment": "POST reviews/r/comments",
  "delivery.list": "targets",
  "delivery.get": "targets/t",
  "insights.getTarget": "targets/t/insights",
  "insights.listPosts": "insights/posts",
  "contentPlan.list": "content-plans",
  "contentPlan.get": "content-plans/l",
  "contentPlan.preview": "content-plans/l/preview",
};
const direct = {
  intentId: "I",
  uploadUrl: "https://storage.example/signed",
  requiredHeaders: { "Content-Type": "video/mp4" },
};
for (const [action, route] of Object.entries(operations)) {
  test(action + " editor, HTTP mapping and tool policy", async () => {
    const f = fixture(action, {}, false, [
      ...(action === "asset.uploadBinary" ? [direct] : []),
    ]);
    const n = f.ctx.getNode();
    const visible = NodeHelpers.getNodeParameters(
      node.description.properties,
      n.parameters,
      true,
      false,
      n,
      node.description,
    );
    assert.equal(visible.operation, n.parameters.operation);
    assert.equal(visible.resource, n.parameters.resource);
    const result = await f.run();
    const req = f.calls[0];
    assert.equal(req.url, base + route.split(" ").at(-1));
    assert.equal(req.method, route.includes(" ") ? route.split(" ")[0] : "GET");
    assert.equal(req.name, "pospoApi");
    if (action === "channel.suggestTimes") {
      assert.deepEqual(result[0].suggestedTimes, [time]);
      assert.equal(result[0].nextSuggestedTime, time);
      assert.equal(result[0].items.length, 1);
    }
    if (action === "post.update") {
      assert.equal(req.body.version, 3);
      assert.equal(req.body.delivery, undefined);
    }
    if (action === "post.upsertSource") {
      const { post, ...fields } = req.body;
      assert.deepEqual(fields, {
        namespace: "sheet",
        sourceId: "row",
        sourceVersion: 2,
        postVersion: 1,
      });
      assert.equal(req.headers["Idempotency-Key"], "key");
      assert.equal(post.inputMode, "destinations");
    }
    if (action === "post.copy")
      assert.deepEqual(req.body, { sourceVersion: 3, targetIds: ["t"] });
    if (action === "review.addComment")
      assert.deepEqual(req.body, { body: "note" });
    if (action === "post.batchSchedule")
      assert.deepEqual(req.body, { items: common.items });
    if (["post.submit", "post.schedule"].includes(action))
      assert.deepEqual(req.body, {
        action: action === "post.submit" ? "submit" : "deliver",
        intent: "schedule",
        scheduledAt: time,
        inputMode: "destinations",
        version: 3,
      });
    const ai = fixture(action, {}, true);
    if (
      [
        "creation.start",
        "delivery.retry",
        "delivery.reconcile",
        "clientConnect.createInvite",
        "asset.uploadBinary",
        "post.upsertSource",
        "post.submit",
        "post.schedule",
        "post.batchSchedule",
        "review.addComment",
      ].includes(action)
    ) {
      await assert.rejects(ai.run(), /AI tools/);
      assert.equal(ai.calls.length, 0);
    } else await ai.run();
  });
}
test("safe defaults, stable retry keys and explicit destinations", async () => {
  const dest = [
    { channelId: "A", format: "carousel", options: { firstComment: "Hi" } },
  ];
  const f = fixture("post.create", {
    assetIds: ["a", "b"],
    destinations: JSON.stringify(dest),
  });
  f.ctx.getInputData = () => [{}, {}];
  await f.run();
  await f.run();
  assert.deepEqual(f.calls[0].body, {
    inputMode: "destinations",
    version: 0,
    content: { text: "sample", assetIds: ["a", "b"] },
    destinations: dest,
  });
  const keys = f.calls.map((c) => c.headers["Idempotency-Key"]);
  assert.match(keys[0], /^[a-f0-9]{64}$/);
  assert.equal(keys[0], keys[2]);
  assert.notEqual(keys[0], keys[1]);
  const custom = fixture("post.create", {
    additionalFields: { idempotencyKey: "stable" },
  });
  await custom.run();
  assert.equal(custom.calls[0].headers["Idempotency-Key"], "stable");
  assert.deepEqual(custom.calls[0].body.destinations, [
    { channelId: "A", format: "text_post" },
    { channelId: "B", format: "text_post" },
  ]);
});
for (const actionMode of ["queue", "schedule", "publish", "submit"]) {
  test("create " + actionMode + " and enforce confirmation", async () => {
    const params = { actionMode };
    const f = fixture("post.create", params);
    await f.run();
    const req = f.calls[0];
    if (actionMode === "queue") {
      assert.equal(req.url, base + "posts/queue");
      assert.deepEqual(req.body.postingPlan, { mode: "shared" });
      assert.equal(req.body.action, "deliver");
    } else
      assert.deepEqual(req.body.delivery, {
        action: actionMode === "submit" ? "submit" : "deliver",
        intent: actionMode === "publish" ? "publish" : "schedule",
        ...(actionMode === "publish" ? {} : { scheduledAt: time }),
      });
    const ai = fixture(
      "post.create",
      { ...params, mediaUrls: "https://example.org/x.png" },
      true,
    );
    if (actionMode === "submit") await ai.run();
    else {
      await assert.rejects(ai.run(), /AI tools/);
      assert.equal(ai.calls.length, 0);
      await assert.rejects(
        fixture("post.create", { ...params, confirmed: "true" }).run(),
        /Confirm/,
      );
    }
  });
}
test("reject unknown actions and missing schedule before any request", async () => {
  for (const op of [
    "post.delete",
    "review.approve",
    "review.decisions",
    "post.publish",
    "post.queue",
  ])
    await assert.rejects(fixture(op, {}, true).run(), /AI tools/);
  await assert.rejects(
    fixture("post.create", { actionMode: "schedule", scheduledAt: "" }).run(),
    /scheduled time/,
  );
  await assert.rejects(
    fixture("post.create", { actionMode: "" }).run(),
    /valid post action/,
  );
});
test("direct PUT is isolated from OAuth and finalizes without an extra body", async () => {
  const f = fixture(
    "asset.uploadBinary",
    { authentication: "oAuth2", filename: "movie.mp4" },
    false,
    [direct, { id: "asset" }],
    { workspaceId: " W " },
  );
  assert.equal((await f.run())[0].assetId, "asset");
  assert.deepEqual(f.calls[0].body, {
    filename: "movie.mp4",
    byteSize: 6,
    contentType: "video/mp4",
    mode: "direct",
  });
  assert.deepEqual(f.puts[0].headers, direct.requiredHeaders);
  assert.equal(f.puts[0].body.toString(), "abcdef");
  assert.equal(f.puts[0].method, "PUT");
  assert.equal(f.puts[0].disableFollowRedirect, true);
  assert.equal(f.calls[1].url, base + "assets/uploads/I/complete");
  assert.equal(f.calls[1].body, undefined);
  assert(
    f.calls.every(
      (r) =>
        r.name === "pospoOAuth2Api" &&
        r.headers["X-Pospo-Workspace-Id"] === "W",
    ),
  );
});
test("multipart uses signed ranges, uncredentialed PUTs and ETags", async () => {
  const parts = [
    { partNumber: 1, start: 0, size: 4 },
    { partNumber: 2, start: 4, size: 2 },
  ];
  const responses = () => [
    { intentId: "I", mode: "multipart", parts },
    ...parts.map((p) => ({
      ...p,
      url: "https://storage.example/" + p.partNumber,
      requiredHeaders: { "Content-Length": String(p.size) },
    })),
    { id: "done" },
  ];
  const f = fixture(
    "asset.uploadBinary",
    { uploadMode: "multipart" },
    false,
    responses(),
  );
  assert.equal((await f.run())[0].assetId, "done");
  assert.deepEqual(
    f.calls.slice(1, 3).map((c) => c.body),
    [{ partNumber: 1 }, { partNumber: 2 }],
  );
  assert.deepEqual(
    f.puts.map((p) => p.body.toString()),
    ["abcd", "ef"],
  );
  for (const p of f.puts)
    assert.deepEqual(Object.keys(p.headers), ["Content-Length"]);
  const broken = fixture("asset.uploadBinary", {}, false, responses());
  broken.ctx.helpers.httpRequest = async () => ({ headers: {} });
  await assert.rejects(broken.run(), /ETag/);
  assert.equal(broken.calls.length, 2);
  const unsafe = fixture("asset.uploadBinary", {}, false, [
    { ...direct, requiredHeaders: { Authorization: "Never" } },
  ]);
  await assert.rejects(unsafe.run(), /authorization header/);
  assert.equal(unsafe.puts.length, 0);
});
test("import images and async video before saving with distinct keys", async () => {
  const url = "https://example.org/a.mov";
  const job = { id: "job", status: "queued", assetId: null };
  const f = fixture(
    "post.create",
    { mediaUrls: common.url + "\n" + url },
    false,
    [{ id: "a" }, job, { status: "ready", assetId: "b" }, { id: "p" }],
  );
  await f.run();
  assert.deepEqual(f.calls[0].body, { url: common.url });
  assert.deepEqual(f.calls[1].body, { url, mode: "async" });
  assert.equal(f.calls[2].url, base + "assets/imports/job");
  assert(f.calls[2].timeout <= 60000);
  assert.deepEqual(f.calls[3].body.content.assetIds, ["a", "b"]);
  assert.equal(
    new Set(
      f.calls
        .filter((c) => c.method === "POST")
        .map((c) => c.headers["Idempotency-Key"]),
    ).size,
    3,
  );
  const pending = fixture("asset.importUrl", { url }, false, [job]);
  assert.deepEqual(await pending.run(), [job]);
  await assert.rejects(
    fixture("asset.importUrl", { url, waitForCompletion: true }, false, [
      job,
      { status: "failed" },
    ]).run(),
    /import failed/,
  );
  await assert.rejects(
    fixture(
      "asset.importUrl",
      { url, waitForCompletion: true, maxWait: 1 },
      false,
      [job, job],
    ).run(),
    /timed out/,
  );
});
for (const op of [
  "asset.list",
  "post.list",
  "review.list",
  "delivery.list",
  "insights.listPosts",
]) {
  test(op + " deduplicates over empty pages and respects limits", async () => {
    const cursor = op === "insights.listPosts";
    const row = (id) => (cursor ? { targetId: id, postId: "shared" } : { id });
    const next = (n) =>
      cursor ? { nextCursor: String(n) } : { nextOffset: n };
    const pages = () => [
      { items: [row("a")], ...next(1) },
      { items: [], ...next(2) },
      { items: [row("a"), row("b"), row("c")] },
    ];
    const f = fixture(
      op,
      {
        returnAll: true,
        additionalFields: { from: time, view: "calendar", channelId: "A" },
      },
      false,
      pages(),
    );
    assert.deepEqual(await f.run(), ["a", "b", "c"].map(row));
    assert.equal(f.calls.length, 3);
    assert.deepEqual(f.calls[2].qs, {
      ...f.calls[0].qs,
      ...(cursor ? { cursor: "2" } : { offset: 2 }),
    });
    if (cursor) assert.equal(f.calls[2].qs.channelId, "A");
    const limited = fixture(op, { limit: 2 }, false, pages());
    assert.deepEqual(await limited.run(), [row("a"), row("b")]);
  });
}
test("PKCE credentials and OAuth polling pin", async () => {
  const oauth = new PospoOAuth2Api();
  const props = Object.fromEntries(
    oauth.properties.map((p) => [p.name, p.default]),
  );
  assert.deepEqual(oauth.extends, ["oAuth2Api"]);
  assert.equal(props.grantType, "pkce");
  assert.equal(props.authUrl, base + "oauth/authorize");
  assert.equal(props.accessTokenUrl, base + "oauth/token");
  assert.equal(props.authentication, "body");
  assert.equal(props.workspaceId, "");
  assert.doesNotMatch(JSON.stringify(oauth), /posts:approve/);
  const f = fixture(
    "account.me",
    { authentication: "oAuth2" },
    false,
    [{ items: [], nextCursor: "next" }],
    { workspaceId: " W " },
  );
  const state = {};
  await new PospoTrigger().poll.call({
    ...f.ctx,
    getMode: () => "trigger",
    getWorkflowStaticData: () => state,
  });
  assert.equal(f.calls[0].name, "pospoOAuth2Api");
  assert.equal(f.calls[0].headers["X-Pospo-Workspace-Id"], "W");
});
test("custom API roots validate before transport and apply to pickers", async () => {
  for (const baseUrl of [
    "http://remote.example",
    "http://localhost.evil.example",
    "file:///tmp/a",
    "https://user@host",
    "https://host/api?key=1",
  ]) {
    const f = fixture("account.me", {}, false, [], { baseUrl });
    await assert.rejects(f.run());
    assert.equal(f.calls.length, 0);
  }
  const page = {
    items: [
      { id: "a", contentType: "image/png" },
      { id: "b", contentType: "video/mp4" },
    ],
  };
  const f = fixture("account.me", {}, false, [page, page], {
    baseUrl: "http://127.0.0.1:3200/api/v1/",
  });
  const loaders = node.methods.loadOptions;
  assert.deepEqual(
    (await loaders.assets.call(f.ctx)).map((a) => a.value),
    ["a", "b"],
  );
  assert.deepEqual(
    (await loaders.images.call(f.ctx)).map((a) => a.value),
    ["", "a"],
  );
  assert.equal(f.calls[0].url, "http://127.0.0.1:3200/api/v1/assets");
});

test("credential test resolves the API root safely with the n8n expression engine", () => {
  const { Workflow } = require("n8n-workflow");
  const { PospoApi } = require("../dist/credentials/PospoApi.credentials.js");
  const workflow = new Workflow({
    id: "1",
    nodes: [],
    connections: {},
    active: false,
    nodeTypes: { getByNameAndVersion() {} },
  });
  const api = new PospoApi();
  const resolve = (baseUrl) =>
    workflow.expression.getSimpleParameterValue(
      { name: "Pospo" },
      api.test.request.baseURL,
      "internal",
      { $credentials: { baseUrl } },
    );
  assert.equal(resolve(undefined), "https://pospo.ai/api/v1");
  assert.equal(
    resolve("https://stage.example/api/v1"),
    "https://stage.example/api/v1",
  );
  assert.equal(
    resolve("http://localhost:3200/api/v1"),
    "http://localhost:3200/api/v1",
  );
  assert.equal(resolve("http://localhost.example/api"), "");
});
test("new step defaults and optional fields survive n8n normalization", () => {
  const params = (values) =>
    NodeHelpers.getNodeParameters(
      node.description.properties,
      values,
      true,
      false,
      { typeVersion: 2, parameters: values },
      node.description,
    );
  const defaults = params({});
  assert.equal(defaults.actionMode, "draft");
  assert.equal(defaults.authentication, "apiKey");
  assert.equal(defaults.rowId, undefined);
  assert.equal(defaults.confirmed, undefined);
  const set = params({
    resource: "post",
    operation: "create",
    actionMode: "schedule",
    scheduledAt: time,
    confirmed: true,
    additionalFields: { idempotencyKey: "K" },
  });
  assert.equal(set.confirmed, true);
  assert.equal(set.scheduledAt, time);
  assert.equal(set.additionalFields.idempotencyKey, "K");
});

test("optional submit time and video format are mapped without direct delivery", async () => {
  const f = fixture(
    "post.create",
    {
      actionMode: "submit",
      scheduledAt: "",
      mediaUrls: ["https://example.org/a.mp4"],
    },
    true,
    [{ id: "job", status: "ready", assetId: "v" }, { id: "p" }],
  );
  await f.run();
  assert.deepEqual(f.calls[1].body.delivery, {
    action: "submit",
    intent: "publish",
  });
  assert.equal(f.calls[1].body.destinations[0].format, "video_post");
  assert.deepEqual(f.calls[1].body.content.assetIds, ["v"]);
});

test("reject repeated page tokens and keep the API page size fixed", async () => {
  const f = fixture("insights.listPosts", { limit: 70 }, false, [
    { items: [], nextCursor: "repeat" },
    { items: [], nextCursor: "repeat" },
  ]);
  await assert.rejects(f.run());
  assert.deepEqual(
    f.calls.map((r) => r.qs.limit),
    [50, 50],
  );
});

test("v2 errors preserve safe diagnostics for continued items", async () => {
  const f = fixture("post.get");
  f.ctx.continueOnFail = () => true;
  f.ctx.helpers.httpRequestWithAuthentication = async () => {
    throw {
      response: {
        status: 403,
        data: {
          error: {
            code: "workspace_mismatch",
            message: "Denied Bearer PRIVATE pospo_key_OTHER",
            requestId: "safe",
          },
        },
      },
    };
  };
  const [error] = await f.run();
  assert.equal(error.statusCode, 403);
  assert.equal(error.code, "workspace_mismatch");
  assert.equal(error.requestId, "safe");
  assert.doesNotMatch(JSON.stringify(error), /PRIVATE|OTHER/);
});

test("start checks price and consent before submitting the original creation", async () => {
  for (const values of [
    { confirmed: false },
    { confirmed: "true" },
    { quoteId: " " },
    { maxCredits: 4 },
    { maxCredits: NaN },
    { quotedCredits: -1 },
    { quotedCredits: undefined },
    { maxCredits: undefined },
    { maxCredits: 5.5 },
  ]) {
    const f = fixture("creation.start", values);
    await assert.rejects(f.run());
    assert.equal(f.calls.length, 0);
  }
  const f = fixture("creation.start", {
    maxCredits: 5,
    additionalFields: { idempotencyKey: "paid-job" },
  });
  await f.run();
  assert.deepEqual(f.calls[0].body, {
    creation: common.creation,
    quoteId: "q",
    maxCredits: 5,
  });
  assert.equal(f.calls[0].headers["Idempotency-Key"], "paid-job");
  const quote = fixture(
    "creation.quote",
    { creation: JSON.stringify(common.creation) },
    true,
  );
  await quote.run();
  assert.deepEqual(quote.calls[0].body, common.creation);
});
test("recovery requires a confirmed retry and never sends a post body", async () => {
  const denied = fixture("delivery.retry", { confirmed: false });
  await assert.rejects(denied.run());
  assert.equal(denied.calls.length, 0);
  for (const action of ["retry", "reconcile"]) {
    const f = fixture("delivery." + action);
    await f.run();
    assert.ok(f.calls[0].headers["Idempotency-Key"]);
    assert.equal(f.calls[0].body, undefined);
  }
});
test("channel filters, invite fields and OAuth presets match REST", async () => {
  const extra = {
    from: time,
    clientLabel: "Fixture",
    expiresInHours: 12,
    brandNote: "Test",
    returnUrl: "https://example.org/done",
    idempotencyKey: "invite",
  };
  const invite = fixture("clientConnect.createInvite", {
    additionalFields: extra,
  });
  await invite.run();
  const { from, idempotencyKey, ...opts } = extra;
  assert.deepEqual(invite.calls[0].body, { platform: "threads", ...opts });
  assert.equal(invite.calls[0].headers["Idempotency-Key"], idempotencyKey);
  const stats = fixture("insights.getChannel", { additionalFields: extra });
  await stats.run();
  assert.deepEqual(stats.calls[0].qs, { from });
  const scopes = new PospoOAuth2Api().properties
    .find((p) => p.name === "scope")
    .options.flatMap((o) => o.value.split(" "));
  for (const scope of [
    "brand:read",
    "creations:write",
    "webhooks:manage",
    "channels:manage",
  ])
    assert.ok(scopes.includes(scope));
});
