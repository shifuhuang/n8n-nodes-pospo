import { createHash } from "node:crypto";
import {
  NodeOperationError,
  type IExecuteFunctions,
  type IDataObject,
} from "n8n-workflow";
import { connection } from "./transport";
import { fetchAllPages } from "./pagination";
import { uploadBinary, importUrl } from "./media";

const lists: Record<string, string> = {
  "asset.list": "assets",
  "post.list": "posts",
  "review.list": "reviews",
  "delivery.list": "targets",
  "insights.listPosts": "insights/posts",
};
const reads = [
  "account.me",
  "brandKit.get",
  "creation.listOptions",
  "creation.getStatus",
  "clientConnect.getInvite",
  "insights.getChannel",
  "channel.list",
  "channel.getOptions",
  "channel.suggestTimes",
  "asset.get",
  "asset.getImportStatus",
  "post.get",
  "post.getBatchJob",
  "review.get",
  "delivery.get",
  "insights.getTarget",
  "contentPlan.list",
  "contentPlan.get",
  "contentPlan.preview",
];
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");

export async function executeV2(
  ctx: IExecuteFunctions,
  i: number,
): Promise<IDataObject[]> {
  const field = (
    key: string,
    fallback: string | boolean | number | IDataObject | string[] = "",
  ) => ctx.getNodeParameter(key, i, fallback) ?? fallback;
  const str = (key: string, fallback = "") =>
    String(field(key, fallback)).trim();
  const fail = (message: string): never => {
    throw new NodeOperationError(ctx.getNode(), message, { itemIndex: i });
  };
  function id(name: string) {
    const value = str(name);
    if (!value || value === "." || value === "..")
      return fail("Select a valid Pospo resource");
    return encodeURIComponent(value);
  }
  function array(name: string): IDataObject[] {
    const value = field(name, "[]");
    try {
      const parsed =
        typeof value === "string" ? JSON.parse(value || "[]") : value;
      if (Array.isArray(parsed)) return parsed;
    } catch {
      /* Report the field without including input data. */
    }
    return fail("Enter a JSON array for " + name);
  }
  const op = str("resource") + "." + str("operation");
  const mode = op === "post.create" ? str("actionMode", "draft") : "";
  const list = lists[op];
  if (
    ctx.getNode().type?.endsWith("Tool") &&
    !list &&
    !reads.includes(op) &&
    ![
      "creation.quote",
      "post.preflight",
      "post.update",
      "post.copy",
      "asset.importUrl",
    ].includes(op) &&
    !(op === "post.create" && ["draft", "submit"].includes(mode))
  )
    return fail(
      "This action is unavailable to AI tools. Use a regular workflow or review delivery in Pospo.",
    );
  if (
    op === "post.create" &&
    !["draft", "submit", "queue", "schedule", "publish"].includes(mode)
  )
    return fail("Select a valid post action");
  if (
    ([
      "post.schedule",
      "post.batchSchedule",
      "delivery.retry",
      "creation.start",
    ].includes(op) ||
      ["schedule", "publish", "queue"].includes(mode)) &&
    field("confirmed", false) !== true
  )
    return fail(
      op === "creation.start"
        ? "Confirm the quote before spending credits"
        : "Confirm the destinations and delivery before continuing",
    );
  const scheduledAt =
    ["post.schedule", "post.submit"].includes(op) ||
    ["schedule", "submit"].includes(mode)
      ? str("scheduledAt")
      : "";
  if ((op === "post.schedule" || mode === "schedule") && !scheduledAt)
    return fail("Select a scheduled time");
  const request = await connection(ctx, field("authentication", "apiKey"));
  const extra = field("additionalFields", {}) as IDataObject;
  const filters = (...keys: string[]) =>
    Object.fromEntries(
      keys
        .filter((k) => extra[k] != null && extra[k] !== "")
        .map((k) => [k, extra[k]]),
    );
  const key = () =>
    String(extra.idempotencyKey ?? "").trim() ||
    hash(
      JSON.stringify([
        ctx.getWorkflow().id,
        ctx.getExecutionId(),
        ctx.getNode().name,
        i,
      ]),
    );
  const get = (path: string, qs?: IDataObject) =>
    request(path, { method: "GET", ...(qs ? { qs } : {}) });
  const write = (
    path: string,
    body: IDataObject,
    token = key(),
    method: "POST" | "PATCH" = "POST",
  ) => request(path, { method, body, headers: { "Idempotency-Key": token } });
  if (list) {
    const qs =
      op === "insights.listPosts"
        ? filters("channelId", "from", "to", "updatedSince")
        : op === "review.list"
          ? filters("view", "from", "to")
          : op === "delivery.list"
            ? filters("from", "to")
            : {};
    return fetchAllPages(
      request,
      list,
      qs,
      field("returnAll", false) === true
        ? Infinity
        : Number(field("limit", 50)),
    );
  }
  const version = () => Number(field("version"));
  switch (op) {
    case "brandKit.get":
      return [await get("brand-kit")];
    case "creation.listOptions":
      return [await get("creation-options")];
    case "creation.getStatus":
      return [await get("creations/" + id("creationId"))];
    case "creation.quote":
    case "creation.start": {
      const raw = field("creation");
      let creation: IDataObject;
      try {
        creation =
          typeof raw === "string" ? JSON.parse(raw) : (raw as IDataObject);
      } catch {
        return fail("Enter valid creation JSON");
      }
      if (
        !creation ||
        !["media", "copy", "cards"].includes(String(creation.kind)) ||
        !creation.input
      )
        return fail("Provide creation kind and input");
      if (op === "creation.quote")
        return [
          await request("creation-quotes", { method: "POST", body: creation }),
        ];
      const quoteId = str("quoteId"),
        credits = field("quotedCredits"),
        maxCredits = field("maxCredits");
      if (
        !quoteId ||
        typeof credits !== "number" ||
        !Number.isSafeInteger(credits) ||
        credits < 0 ||
        typeof maxCredits !== "number" ||
        !Number.isSafeInteger(maxCredits) ||
        credits > maxCredits
      )
        return fail("Supply a valid quote and check the credit limit");
      return [await write("creations", { creation, quoteId, maxCredits })];
    }
    case "delivery.retry":
    case "delivery.reconcile":
      return [
        await request(
          "targets/" +
            id("targetId") +
            "/" +
            str("operation") +
            "/" +
            id("attemptId"),
          { method: "POST", headers: { "Idempotency-Key": key() } },
        ),
      ];
    case "insights.getChannel":
      return [
        await get(
          "channels/" + id("channelId") + "/insights",
          filters("from", "to"),
        ),
      ];
    case "clientConnect.getInvite":
      return [await get("channel-connections/invites/" + id("inviteId"))];
    case "clientConnect.createInvite":
      return [
        await write("channel-connections/invites", {
          platform: str("platform"),
          ...filters("clientLabel", "brandNote", "returnUrl", "expiresInHours"),
        }),
      ];
    case "account.me":
      return [await get("me")];
    case "channel.list":
      return (await get("channels")).items;
    case "channel.getOptions":
      return [
        await get(
          "channels/" + id("channelId") + "/options",
          filters("boardId", "bookmark", "pageSize"),
        ),
      ];
    case "channel.suggestTimes": {
      const data = await get(
        "channels/" + id("channelId") + "/suggested-slots",
        filters("format", "bufferHours"),
      );
      const times = data.items.map((slot: IDataObject) => slot.utc);
      return [
        { ...data, suggestedTimes: times, nextSuggestedTime: times[0] ?? null },
      ];
    }
    case "asset.get":
      return [await get("assets/" + id("assetId"))];
    case "asset.getImportStatus":
      return [await get("assets/imports/" + id("importId"))];
    case "asset.uploadBinary":
      return [await uploadBinary(ctx, i, request, key())];
    case "asset.importUrl":
      return [
        await importUrl(
          ctx,
          request,
          str("url"),
          str("kind", "auto"),
          key(),
          field("waitForCompletion", false) === true,
          Number(field("maxWait", 60)),
        ),
      ];
    case "post.get":
      return [await get("posts/" + id("postId"))];
    case "post.getBatchJob":
      return [await get("posts/batch/jobs/" + id("jobId"))];
    case "post.batchSchedule":
      return [await write("posts/batch/jobs", { items: array("items") })];
    case "post.copy":
      return [
        await write("posts/" + id("postId") + "/duplicate", {
          sourceVersion: version(),
          targetIds: [str("targetId")],
        }),
      ];
    case "post.submit":
    case "post.schedule":
      return [
        await write("posts/" + id("postId") + "/delivery", {
          inputMode: "destinations",
          version: version(),
          action: op === "post.submit" ? "submit" : "deliver",
          intent: scheduledAt ? "schedule" : "publish",
          ...(scheduledAt ? { scheduledAt } : {}),
        }),
      ];
    case "post.create":
    case "post.upsertSource":
    case "post.update":
    case "post.preflight": {
      const assetIds = [...(field("assetIds", []) as string[])];
      const destinations = array("destinations");
      const channels = field("channelIds", []) as string[];
      if (!destinations.length && !channels.length)
        return fail("Select channels or enter destinations");
      const media = op === "post.create" ? field("mediaUrls") : "";
      const urls = (Array.isArray(media) ? media : String(media).split(/\r?\n/))
        .map((url) => String(url).trim())
        .filter(Boolean);
      for (const [index, url] of urls.entries()) {
        const imported = await importUrl(
          ctx,
          request,
          url,
          "auto",
          hash(key() + ":media:" + index),
          true,
          60,
        );
        assetIds.push(imported.assetId);
      }
      const format =
        str("format") ||
        (assetIds.length > 1
          ? "carousel"
          : assetIds.length
            ? /\.(mp4|mov)(?:[?#]|$)/i.test(urls[0] ?? "")
              ? "video_post"
              : "image_post"
            : "text_post");
      const post = {
        inputMode: "destinations",
        content: { text: String(field("text")), assetIds },
        destinations: destinations.length
          ? destinations
          : channels.map((channelId) => ({ channelId, format })),
      };
      if (op === "post.preflight")
        return [
          await request("posts/preflight", { method: "POST", body: post }),
        ];
      if (op === "post.update")
        return [
          await write(
            "posts/" + id("postId"),
            { ...post, version: version() },
            key(),
            "PATCH",
          ),
        ];
      if (op === "post.upsertSource")
        return [
          await write(
            "workflow-records",
            {
              namespace: str("namespace"),
              sourceId: str("rowId"),
              sourceVersion: Number(field("rowVersion")),
              postVersion: Number(field("currentVersion")),
              post,
            },
            str("operationKey"),
          ),
        ];
      if (mode === "queue")
        return [
          await write("posts/queue", {
            action: "deliver",
            postingPlan: { mode: "shared" },
            post,
          }),
        ];
      const delivery = {
        action: mode === "submit" ? "submit" : "deliver",
        intent: scheduledAt ? "schedule" : "publish",
        ...(scheduledAt ? { scheduledAt } : {}),
      };
      return [
        await write("posts", {
          ...post,
          version: 0,
          ...(mode === "draft" ? {} : { delivery }),
        }),
      ];
    }
    case "review.get":
      return [await get("reviews/" + id("reviewId"))];
    case "review.addComment":
      return [
        await write("reviews/" + id("reviewId") + "/comments", {
          body: str("body"),
          ...filters("parentId"),
        }),
      ];
    case "delivery.get":
      return [await get("targets/" + id("targetId"))];
    case "insights.getTarget":
      return [await get("targets/" + id("targetId") + "/insights")];
    case "contentPlan.list":
      return (await get("content-plans")).items;
    case "contentPlan.get":
      return [await get("content-plans/" + id("planId"))];
    case "contentPlan.preview":
      return [await get("content-plans/" + id("planId") + "/preview")];
    default:
      return fail("Unknown Pospo operation");
  }
}
