import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import {
  NodeConnectionTypes,
  NodeOperationError,
  sleep,
  type IHookFunctions,
  type IWebhookFunctions,
  type IWebhookResponseData,
  type INodeType,
  type INodeTypeDescription,
  type IDataObject,
} from "n8n-workflow";
import { authentication, credentials, connection } from "./transport";
import { formatPospoError } from "./errors";

const events = [
  "channel.connected",
  "channel.disconnected",
  "connection.action_required",
  "creation.completed",
  "creation.failed",
  "delivery.status_changed",
  "insights.updated",
  "post.failed",
  "post.published",
  "post.scheduled",
  "review.approved",
  "review.changes_requested",
  "review.requested",
  "review.status_changed",
  "target.status_changed",
];
const managed = { show: { mode: ["managed"] } };
const manual = { show: { mode: ["manual"] } };
const root = "webhook-subscriptions";
const pathFor = (id: string) => root + "/" + encodeURIComponent(id);
const headers = (key: string) => ({ "Idempotency-Key": key });
const api = (ctx: IHookFunctions | IWebhookFunctions) =>
  connection(ctx, ctx.getNodeParameter("authentication", "apiKey"));
function clear(state: IDataObject) {
  for (const key of [
    "subscriptionId",
    "signingKey",
    "version",
    "status",
    "recent",
  ])
    delete state[key];
}
async function checkExists(this: IHookFunctions) {
  if (this.getNodeParameter("mode") === "manual") return true;
  const state = this.getWorkflowStaticData("node");
  if (!state.subscriptionId) return false;
  const request = await api(this);
  try {
    const row = await request(pathFor(String(state.subscriptionId)));
    if (row.state !== "revoked") {
      if (!state.signingKey || row.id !== state.subscriptionId)
        throw new NodeOperationError(
          this.getNode(),
          "Reconcile this subscription before activating",
        );
      state.version = row.version;
      state.status = row.state;
      return true;
    }
  } catch (error) {
    const diagnostic = formatPospoError(error);
    if (diagnostic.statusCode !== 404)
      throw new NodeOperationError(this.getNode(), diagnostic.message);
  }
  clear(state);
  return false;
}
async function create(this: IHookFunctions) {
  if (this.getNodeParameter("mode") === "manual") return true;
  const state = this.getWorkflowStaticData("node");
  const url = this.getNodeWebhookUrl("default");
  const selected = this.getNodeParameter("eventTypes") as string[];
  const ids = this.getNodeParameter("channelIds", "");
  const channels = Array.isArray(ids)
    ? ids
    : String(ids)
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
  if (
    !url ||
    !selected.length ||
    (!channels.length &&
      selected.some(
        (x) =>
          ![
            "channel.connected",
            "creation.completed",
            "creation.failed",
          ].includes(x),
      ))
  )
    throw new NodeOperationError(
      this.getNode(),
      "Choose events and supply channel IDs for channel events",
    );
  const request = await api(this);
  const instance = this.getWorkflow().id + "-" + this.getNode().id;
  const row = await request(root, {
    method: "POST",
    headers: headers(randomUUID()),
    body: {
      url,
      name: this.getNode().name,
      instance,
      events: selected,
      channels,
    },
  });
  if (!row.id || !row.signingKey || row.state !== "pending" || !row.version)
    throw new NodeOperationError(
      this.getNode(),
      "Reconcile the pending receiver before retrying",
    );
  Object.assign(state, {
    subscriptionId: row.id,
    signingKey: row.signingKey,
    status: row.state,
    version: row.version,
  });
  return true;
}
async function remove(this: IHookFunctions) {
  const state = this.getWorkflowStaticData("node");
  if (this.getNodeParameter("mode") === "managed" && state.subscriptionId) {
    const request = await api(this);
    try {
      const row = await request(pathFor(String(state.subscriptionId)), {
        method: "DELETE",
        headers: headers("delete-" + state.subscriptionId),
      });
      if (row.state !== "revoked")
        throw new NodeOperationError(
          this.getNode(),
          "Check subscription revocation before removing the key",
        );
    } catch (error) {
      const diagnostic = formatPospoError(error);
      if (diagnostic.statusCode !== 404)
        throw new NodeOperationError(this.getNode(), diagnostic.message);
    }
  }
  clear(state);
  return true;
}
async function confirm(ctx: IWebhookFunctions, state: IDataObject) {
  const request = await api(ctx);
  const path = pathFor(String(state.subscriptionId));
  // The server commits tested=true and increments version only after receiving 204.
  for (let attempt = 0; attempt < 6; attempt++) {
    const row = await request(path);
    if (row.id !== state.subscriptionId || row.replacePending) break;
    if (row.state === "active") {
      state.status = "active";
      state.version = row.version;
      return;
    }
    if (row.state === "pending" && row.tested) {
      const active = await request(path + "/confirm", {
        method: "POST",
        headers: headers("confirm-" + row.id + "-" + row.version),
        body: { version: row.version },
      });
      if (active.id !== row.id || active.state !== "active") break;
      state.status = "active";
      state.version = active.version;
      return;
    }
    await sleep(250);
  }
  throw new NodeOperationError(
    ctx.getNode(),
    "Check the pending subscription and retry its signed test",
  );
}

export class PospoWebhookTrigger implements INodeType {
  description: INodeTypeDescription = {
    subtitle: '={{$parameter["mode"]}}',
    displayName: "Pospo Webhook Trigger",
    name: "pospoWebhookTrigger",
    group: ["trigger"],
    version: 1,
    icon: { light: "file:pospo.svg", dark: "file:pospo-dark.svg" },
    description: "Receive signed Pospo events",
    defaults: { name: "Pospo Webhook Trigger" },
    inputs: [],
    outputs: [NodeConnectionTypes.Main],
    credentials: credentials.map((c) => ({
      ...c,
      displayOptions: { show: { ...managed.show, ...c.displayOptions.show } },
    })),
    webhooks: [
      {
        name: "default",
        httpMethod: "POST",
        responseMode: "onReceived",
        path: "pospo",
        rawBody: true,
      },
    ],
    properties: [
      {
        displayName: "Mode",
        name: "mode",
        type: "options",
        noDataExpression: true,
        default: "managed",
        options: [
          { name: "Managed Subscription", value: "managed" },
          { name: "Manual Signing Secret", value: "manual" },
        ],
      },
      { ...authentication, displayOptions: managed, default: "oAuth2" },
      {
        displayName: "Event Types",
        name: "eventTypes",
        type: "multiOptions",
        default: ["target.status_changed"],
        required: true,
        options: events.map((value) => ({ name: value, value })),
        displayOptions: managed,
      },
      {
        displayName: "Channel IDs",
        name: "channelIds",
        type: "string",
        default: "",
        description:
          "Comma-separated IDs required except for creation events and channel.connected",
        displayOptions: managed,
      },
      {
        displayName: "Signing Secret",
        name: "signingSecret",
        type: "string",
        typeOptions: { password: true },
        default: "",
        required: true,
        displayOptions: manual,
      },
      {
        displayName: "Next Signing Secret",
        name: "nextSigningSecret",
        type: "string",
        typeOptions: { password: true },
        default: "",
        description:
          "Optional second secret during the 24-hour rotation window",
        displayOptions: manual,
      },
    ],
  };
  webhookMethods = { default: { checkExists, create, delete: remove } };
  async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
    const req = this.getRequestObject();
    const res = this.getResponseObject();
    const stop = (code: number) => {
      res.status(code).send();
      return { noWebhookResponse: true };
    };
    const raw = (req as { rawBody?: Buffer | string }).rawBody;
    const get = (key: string) => {
      const v = Object.entries(req.headers).find(
        ([k]) => k.toLowerCase() === key,
      )?.[1];
      return typeof v === "string" ? v : "";
    };
    const ts = get("x-pospo-timestamp"),
      id = get("x-pospo-event-id");
    if (
      !(Buffer.isBuffer(raw) || typeof raw === "string") ||
      !id ||
      !/^\d+$/.test(ts) ||
      Math.abs(Math.floor(Date.now() / 1000) - Number(ts)) > 300
    )
      return stop(401);
    const state = this.getWorkflowStaticData("node");
    const isManaged = this.getNodeParameter("mode") === "managed";
    const keys = isManaged
      ? [state.signingKey]
      : [
          this.getNodeParameter("signingSecret", ""),
          this.getNodeParameter("nextSigningSecret", ""),
        ];
    if (typeof keys[0] !== "string" || !keys[0].trim()) return stop(401);
    const signatures = [get("x-pospo-signature"), get("x-pospo-signature-next")]
      .filter((s) => /^v1=[a-f\d]{64}$/i.test(s))
      .map((s) => Buffer.from(s.slice(3), "hex"));
    if (
      !keys.some((key) => {
        if (typeof key !== "string" || !key.trim()) return false;
        const mac = createHmac("sha256", key)
          .update(ts + ".")
          .update(raw)
          .digest();
        return signatures.some(
          (sig) => sig.length === mac.length && timingSafeEqual(sig, mac),
        );
      })
    )
      return stop(403);
    let payload: IDataObject;
    try {
      payload = JSON.parse(raw.toString());
    } catch {
      return stop(403);
    }
    if (!payload || payload.id !== id || typeof payload.type !== "string")
      return stop(403);
    if (payload.type === "test" || payload.type === "webhook.test") {
      if (isManaged && payload.subjectId !== state.subscriptionId)
        return stop(403);
      const response = stop(204);
      if (isManaged && state.status === "pending") await confirm(this, state);
      return response;
    }
    const recent = (state.recent ?? []) as string[];
    if (recent.includes(id)) return stop(200);
    state.recent = [...recent.slice(-499), id];
    return { workflowData: [[{ json: payload }]] };
  }
}
