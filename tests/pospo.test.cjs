const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Pospo } = require("../dist/nodes/Pospo/Pospo.node.js");
const { PospoTrigger } = require("../dist/nodes/Pospo/PospoTrigger.node.js");
function fixture(fields) {
  const calls = [];
  const state = {};
  return {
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
