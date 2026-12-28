import {
  NodeConnectionTypes,
  NodeOperationError,
  type IDataObject,
  type IExecuteFunctions,
  type ILoadOptionsFunctions,
  type INodeExecutionData,
  type INodeProperties,
  type INodeType,
  type INodeTypeDescription,
} from "n8n-workflow";

const actions = [
  ["Check Access", "me", "Check access"],
  ["List Channels", "channels", "List channels"],
  ["Preflight", "preflight", "Check content before saving"],
  ["Save Draft", "save", "Save a private draft"],
  ["Read Post", "post", "Read a saved post"],
  ["Submit for Review", "submit", "Submit an existing version for review"],
  ["Schedule Post", "schedule", "Schedule a post"],
  ["Read Review", "review", "Read a review"],
  ["Get Delivery", "delivery", "Get a delivery result"],
  ["Get Insights", "insights", "Read snapshot metrics"],
  ["List Insights", "report", "List recent post metrics"],
  ["Copy to Draft", "copy", "Copy published content to a private draft"],
  ["Suggest Times", "slots", "Suggest posting times"],
  ["List Plans", "plans", "List available content plans"],
];
// Workflows saved before 0.1.1 use flat fields. Keep their editor and
// execution layout pinned to v1, including optional image-only drafts.
function optionalFields(
  operation: string[],
  fields: INodeProperties[],
): INodeProperties[] {
  return [
    ...fields.map((field) => ({
      ...field,
      displayOptions: { show: { operation, "@version": [1] } },
    })),
    {
      displayName: "Additional Fields",
      name: "additionalFields",
      type: "collection",
      placeholder: "Add Field",
      default: {},
      displayOptions: { show: { operation, "@version": [1.1] } },
      options: fields,
    },
  ];
}

function formatPospoError(error: unknown) {
  const object = (value: unknown): Record<string, unknown> =>
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const clean = (value: unknown) =>
    typeof value === "string"
      ? value
          .replace(/Bearer\s+[^\s"',;]+|pospo_[\w.-]+/gi, "[redacted]")
          .replace(
            /(api[-_ ]?key["']?\s*[:=]\s*["']?)[^\s"',;]+/gi,
            "$1[redacted]",
          )
          .trim()
      : "";
  const source = object(error);
  const cause = object(source.cause ?? source.errorResponse);
  const response = object(source.response ?? cause.response);
  const status = Number(
    source.statusCode ?? source.httpCode ?? response.status ?? cause.statusCode,
  );
  let body =
    response.data ??
    response.body ??
    source.error ??
    cause.error ??
    source.body ??
    cause.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      // Never display raw transport errors or non-JSON responses.
    }
  }
  const envelope = object(body);
  const detail = object(envelope.error ?? envelope);
  const code = clean(detail.code);
  const requestId = clean(
    detail.requestId ?? envelope.requestId ?? source.requestId,
  );
  const statusCode =
    Number.isInteger(status) && status >= 100 && status <= 599
      ? status
      : undefined;
  const reason =
    clean(detail.message) ||
    (error instanceof NodeOperationError
      ? clean(error.message)
      : "Check the connection, resource and current version before retrying");
  const message = [
    statusCode && `Pospo API ${statusCode}`,
    code && `(${code})`,
    reason,
    requestId && `[requestId: ${requestId}]`,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    message,
    ...(statusCode && { statusCode }),
    ...(code && { code }),
    ...(requestId && { requestId }),
  };
}

export class Pospo implements INodeType {
  description: INodeTypeDescription = {
    icon: { light: "file:pospo.svg", dark: "file:pospo-dark.svg" },
    subtitle: '={{$parameter["operation"]}}',
    usableAsTool: true,
    displayName: "Pospo",
    name: "pospo",
    group: ["output"],
    version: [1, 1.1],
    defaultVersion: 1.1,
    description: "Save, review and track social content in Pospo",
    defaults: { name: "Pospo" },
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    credentials: [{ name: "pospoApi", required: true }],
    properties: [
      {
        displayName: "Operation",
        name: "operation",
        type: "options",
        noDataExpression: true,
        options: actions.map(([name, value, action]) => ({
          name,
          value,
          action,
        })),
        default: "me",
      },
      {
        displayName: "Channel Name or ID",
        name: "channelId",
        type: "options",
        typeOptions: { loadOptionsMethod: "channels" },
        required: true,
        default: "",
        description:
          'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
        displayOptions: { show: { operation: ["preflight", "save", "slots"] } },
      },
      ...optionalFields(
        ["slots"],
        [
          {
            displayName: "Destination Format",
            name: "format",
            type: "string",
            default: "",
            description: "Use the channel format ID to compare like posts",
          },
        ],
      ),
      ...optionalFields(
        ["report"],
        [
          {
            displayName: "Report Channel Name or ID",
            name: "channelId",
            type: "options",
            typeOptions: { loadOptionsMethod: "channels" },
            default: "",
            description:
              'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
          },
          {
            displayName: "Report Start",
            name: "from",
            type: "dateTime",
            default: "",
          },
          {
            displayName: "Report End (Exclusive)",
            name: "to",
            type: "dateTime",
            default: "",
          },
          {
            displayName: "Page Cursor",
            name: "cursor",
            type: "string",
            default: "",
            description:
              "Use nextCursor with the original report dates and channel",
          },
        ],
      ),
      ...optionalFields(
        ["preflight", "save"],
        [
          {
            displayName: "Text",
            name: "text",
            type: "string",
            default: "",
            typeOptions: { rows: 4 },
          },
          {
            displayName: "Image Name or ID",
            name: "assetId",
            type: "options",
            typeOptions: { loadOptionsMethod: "images" },
            default: "",
            description:
              'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
          },
        ],
      ),
      {
        displayName: "Post ID",
        name: "postId",
        type: "string",
        default: "",
        required: true,
        displayOptions: {
          show: { operation: ["post", "submit", "schedule", "copy"] },
        },
      },
      {
        displayName: "Post Version",
        name: "version",
        type: "number",
        default: 1,
        required: true,
        displayOptions: { show: { operation: ["submit", "schedule", "copy"] } },
      },
      {
        displayName: "Review ID",
        name: "reviewId",
        type: "string",
        default: "",
        required: true,
        displayOptions: { show: { operation: ["review"] } },
      },
      {
        displayName: "Target ID",
        name: "targetId",
        type: "string",
        default: "",
        required: true,
        displayOptions: {
          show: { operation: ["delivery", "insights", "copy"] },
        },
      },
      {
        displayName: "Scheduled Time",
        name: "scheduledAt",
        type: "dateTime",
        required: true,
        default: "",
        displayOptions: { show: { operation: ["schedule", "submit"] } },
      },
      {
        displayName: "Confirm Schedule",
        name: "confirmed",
        required: true,
        type: "boolean",
        default: false,
        description:
          "Whether the user confirmed the selected post, channel and time",
        displayOptions: { show: { operation: ["schedule"] } },
      },
      {
        displayName: "Row ID",
        name: "rowId",
        type: "string",
        default: "",
        required: true,
        displayOptions: { show: { operation: ["save"] } },
      },
      {
        displayName: "Row Version",
        name: "rowVersion",
        required: true,
        type: "number",
        default: 1,
        displayOptions: { show: { operation: ["save"] } },
      },
      {
        displayName: "Current Draft Version",
        name: "currentVersion",
        required: true,
        type: "number",
        default: 0,
        displayOptions: { show: { operation: ["save"] } },
      },
      {
        displayName: "Operation Key",
        name: "operationKey",
        type: "string",
        default: "",
        required: true,
        description:
          "A stable key for this exact write, reused only when retrying it",
        displayOptions: {
          show: { operation: ["save", "schedule", "submit", "copy"] },
        },
      },
    ],
  };
  methods = {
    loadOptions: {
      async channels(this: ILoadOptionsFunctions) {
        const result = await this.helpers.httpRequestWithAuthentication.call(
          this,
          "pospoApi",
          { url: "https://pospo.ai/api/v1/channels" },
        );
        return result.data.items.map((c: IDataObject) => ({
          name: String(c.name) + " · " + c.platform,
          value: String(c.id),
        }));
      },
      async images(this: ILoadOptionsFunctions) {
        const result = await this.helpers.httpRequestWithAuthentication.call(
          this,
          "pospoApi",
          { url: "https://pospo.ai/api/v1/assets" },
        );
        return [
          { name: "None", value: "" },
          ...result.data.items
            .filter((a: IDataObject) =>
              String(a.contentType).startsWith("image/"),
            )
            .map((a: IDataObject) => ({
              name: String(a.filename ?? a.id),
              value: String(a.id),
            })),
        ];
      },
    },
  };
  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const output: INodeExecutionData[] = [];
    for (let i = 0; i < this.getInputData().length; i++) {
      try {
        const field = (key: string) => this.getNodeParameter(key, i, "");
        const id = (key: string) => {
          const value = String(field(key));
          if (!value || value === "." || value === "..")
            throw new NodeOperationError(
              this.getNode(),
              "Select a valid resource",
              { itemIndex: i },
            );
          return encodeURIComponent(value);
        };
        const operation = String(field("operation"));
        const grouped =
          this.getNode().typeVersion === 1.1 &&
          ["report", "preflight", "save", "slots"].includes(operation);
        const extra = grouped
          ? (this.getNodeParameter("additionalFields", i, {}) as IDataObject)
          : undefined;
        const optional = (key: string) =>
          String(extra ? (extra[key] ?? "") : field(key));
        let path: string;
        let qs: IDataObject | undefined;
        let body: IDataObject | undefined;
        if (
          this.getNode().type?.endsWith("Tool") &&
          ["schedule", "submit", "save", "copy"].includes(operation)
        )
          throw new NodeOperationError(
            this.getNode(),
            "Use a regular workflow for writes",
          );
        switch (operation) {
          case "me":
          case "channels":
            path = operation;
            break;
          case "plans":
            path = "content-plans";
            break;
          case "report":
            path = "insights/posts";
            qs = {};
            for (const key of ["channelId", "from", "to", "cursor"]) {
              const value = optional(key);
              if (value) qs[key] = value;
            }
            break;
          case "slots":
            path = "channels/" + id("channelId") + "/suggested-slots";
            if (optional("format")) qs = { format: optional("format") };
            break;
          case "review":
            path = "reviews/" + id("reviewId");
            break;
          case "post":
            path = "posts/" + id("postId");
            break;
          case "insights":
          case "delivery":
            path =
              "targets/" +
              id("targetId") +
              (operation === "insights" ? "/insights" : "");
            break;
          case "save":
          case "preflight": {
            const image = optional("assetId");
            const post = {
              inputMode: "destinations",
              content: {
                text: optional("text"),
                assetIds: image ? [image] : [],
              },
              destinations: [
                {
                  channelId: String(field("channelId")),
                  format: image ? "image_post" : "text_post",
                },
              ],
            };
            path =
              operation === "save" ? "workflow-records" : "posts/preflight";
            body =
              operation === "save"
                ? {
                    namespace: "n8n-" + this.getWorkflow().id,
                    sourceId: String(field("rowId")),
                    sourceVersion: Number(field("rowVersion")),
                    postVersion: Number(field("currentVersion")),
                    post,
                  }
                : post;
            break;
          }
          case "copy":
            path = "posts/" + id("postId") + "/duplicate";
            body = {
              targetIds: [String(field("targetId"))],
              sourceVersion: Number(field("version")),
            };
            break;
          case "submit":
          case "schedule":
            if (operation === "schedule" && field("confirmed") !== true)
              throw new NodeOperationError(
                this.getNode(),
                "Confirm the post and time before scheduling",
                { itemIndex: i },
              );
            path = "posts/" + id("postId") + "/delivery";
            body = {
              action: operation === "submit" ? "submit" : "deliver",
              inputMode: "destinations",
              version: Number(field("version")),
              intent: "schedule",
              scheduledAt: String(field("scheduledAt")),
            };
            break;
          default:
            throw new NodeOperationError(this.getNode(), "Unknown operation", {
              itemIndex: i,
            });
        }
        const response = await this.helpers.httpRequestWithAuthentication.call(
          this,
          "pospoApi",
          {
            method: body ? "POST" : "GET",
            url: "https://pospo.ai/api/v1/" + path,
            ...(qs ? { qs } : {}),
            ...(body
              ? {
                  body,
                  headers:
                    operation === "preflight"
                      ? {}
                      : { "Idempotency-Key": String(field("operationKey")) },
                }
              : {}),
            json: true,
          },
        );
        output.push({ json: response.data, pairedItem: { item: i } });
      } catch (error) {
        const { message, ...diagnostics } = formatPospoError(error);
        if (!this.continueOnFail())
          throw new NodeOperationError(this.getNode(), message, {
            itemIndex: i,
          });
        output.push({
          json: { error: message, ...diagnostics },
          pairedItem: { item: i },
        });
      }
    }
    return [output];
  }
}
