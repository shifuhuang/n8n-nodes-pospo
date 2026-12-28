import {
  NodeOperationError,
  type IExecuteFunctions,
  type ILoadOptionsFunctions,
  type IPollFunctions,
  type IHookFunctions,
  type IWebhookFunctions,
  type INodeProperties,
  type IHttpRequestOptions,
} from "n8n-workflow";

export const authentication: INodeProperties = {
  displayName: "Authentication",
  name: "authentication",
  type: "options",
  noDataExpression: true,
  required: true,
  options: [
    { name: "API Key", value: "apiKey" },
    { name: "OAuth2", value: "oAuth2" },
  ],
  default: "apiKey",
  description: "Use a workspace key or sign in with member OAuth2",
};
export const credentials = [
  {
    name: "pospoApi",
    required: true,
    displayOptions: { show: { authentication: ["apiKey"] } },
  },
  {
    name: "pospoOAuth2Api",
    required: true,
    displayOptions: { show: { authentication: ["oAuth2"] } },
  },
];
type Context =
  | IExecuteFunctions
  | ILoadOptionsFunctions
  | IPollFunctions
  | IHookFunctions
  | IWebhookFunctions;
export async function connection(ctx: Context, auth: unknown) {
  const oauth = auth === "oAuth2";
  const name = oauth ? "pospoOAuth2Api" : "pospoApi";
  const values = await ctx.getCredentials(name);
  const base = String((!oauth && values.baseUrl) || "https://pospo.ai/api/v1")
    .trim()
    .replace(/\/+$/, "");
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw new NodeOperationError(ctx.getNode(), "Enter a valid Pospo API URL");
  }
  if (
    !/^https?:\/\/[^/]/i.test(base) ||
    /[\\\s]/.test(base) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
  )
    throw new NodeOperationError(
      ctx.getNode(),
      "Use HTTPS or an HTTP loopback address for Pospo",
    );
  const pin = oauth && String(values.workspaceId ?? "").trim();
  return async (path: string, options: Partial<IHttpRequestOptions> = {}) => {
    const result = await ctx.helpers.httpRequestWithAuthentication.call(
      ctx,
      name,
      {
        disableFollowRedirect: true,
        ...options,
        url: base + "/" + path,
        json: true,
        ...(pin
          ? { headers: { ...options.headers, "X-Pospo-Workspace-Id": pin } }
          : {}),
      },
    );
    return result.data;
  };
}
export type RequestPospo = Awaited<ReturnType<typeof connection>>;
