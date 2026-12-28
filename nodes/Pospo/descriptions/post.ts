import {
  group,
  field,
  id,
  time,
  pages,
  extra,
  key,
  picker,
  choice,
} from "./fields";
export const post = {
  create: "Create Post",
  upsertSource: "Upsert by Source Record",
  preflight: "Preflight",
  get: "Get Post",
  list: "List Posts",
  update: "Update Draft",
  submit: "Submit for Review",
  schedule: "Schedule Post",
  copy: "Copy to Draft",
  batchSchedule: "Batch Schedule",
  getBatchJob: "Get Batch Job",
};
const draft = ["create", "preflight", "upsertSource", "update"];
const confirmed = field(
  "confirmed",
  "Confirmed",
  "Whether you have checked the content, destinations and delivery time",
  { type: "boolean", default: false },
);
const schedule = time("scheduledAt", "Scheduled Time");
export const postFields = [
  ...pages("post"),
  ...group(
    "post",
    ["create"],
    choice(
      "actionMode",
      "Action Mode",
      "Draft saves privately. Submit requests independent review. Queue, schedule and publish can deliver publicly.",
      ["draft", "submit", "queue", "schedule", "publish"],
    ),
  ),
  ...group(
    "post",
    draft,
    picker("channelIds", "Channel Names or IDs", "channels", true),
    field(
      "format",
      "Format",
      "Common format ID for selected channels. Leave blank for text or a single image.",
    ),
    field(
      "destinations",
      "Destinations",
      "JSON array of channelId, format and optional options or platformOptions. Overrides channel selection.",
      { type: "json", default: "[]" },
    ),
    field("text", "Text", "Post caption or message", {
      typeOptions: { rows: 4 },
    }),
    picker("assetIds", "Asset Names or IDs", "assets", true),
  ),
  ...group(
    "post",
    ["create"],
    field(
      "mediaUrls",
      "Media URLs",
      "Public HTTPS images or MP4/MOV videos, one per line. Imported before creating the post.",
      { typeOptions: { rows: 3 } },
    ),
    {
      ...schedule,
      displayOptions: { show: { actionMode: ["submit", "schedule"] } },
    },
    {
      ...confirmed,
      displayOptions: {
        show: { actionMode: ["schedule", "queue", "publish"] },
      },
    },
  ),
  ...group(
    "post",
    ["upsertSource"],
    field(
      "namespace",
      "Namespace",
      "Stable source system or sheet identifier",
      { required: true },
    ),
    field(
      "rowId",
      "Row ID",
      "Stable source record identifier within this namespace",
      { required: true },
    ),
    field("rowVersion", "Row Version", "Increasing source revision", {
      type: "number",
      default: 1,
      required: true,
    }),
    field(
      "currentVersion",
      "Current Draft Version",
      "Zero for a new record or latest draft version",
      { type: "number", default: 0, required: true },
    ),
    field(
      "operationKey",
      "Operation Key",
      "Unique key for this exact revision, reused only for retries",
      { required: true },
    ),
  ),
  ...group(
    "post",
    ["get", "update", "submit", "schedule", "copy"],
    id("postId", "Post ID"),
  ),
  ...group(
    "post",
    ["update", "submit", "schedule", "copy"],
    field("version", "Post Version", "Use the latest saved version", {
      type: "number",
      required: true,
      default: 1,
    }),
  ),
  ...group("post", ["submit", "schedule"], schedule),
  ...group("post", ["schedule", "batchSchedule"], confirmed),
  ...group("post", ["copy"], id("targetId", "Target ID")),
  ...group(
    "post",
    ["batchSchedule"],
    field(
      "items",
      "Items",
      "JSON array of up to 200 unique ID and post pairs, each with delivery instructions",
      { type: "json", required: true, default: "[]" },
    ),
  ),
  ...group("post", ["getBatchJob"], id("jobId", "Job ID")),
  ...group(
    "post",
    ["create", "update", "submit", "schedule", "copy", "batchSchedule"],
    extra(key),
  ),
];
