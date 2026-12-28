import type { ICredentialType, INodeProperties } from "n8n-workflow";

export class PospoOAuth2Api implements ICredentialType {
  name = "pospoOAuth2Api";
  displayName = "Pospo OAuth2 API";
  icon = "file:../nodes/Pospo/pospo.svg" as const;
  documentationUrl = "https://pospo.ai/docs/developers/authentication";
  extends = ["oAuth2Api"];
  properties: INodeProperties[] = [
    {
      displayName: "Grant Type",
      name: "grantType",
      type: "hidden",
      default: "pkce",
    },
    {
      displayName: "Authorization URL",
      name: "authUrl",
      type: "hidden",
      default: "https://pospo.ai/api/v1/oauth/authorize",
    },
    {
      displayName: "Access Token URL",
      name: "accessTokenUrl",
      type: "hidden",
      default: "https://pospo.ai/api/v1/oauth/token",
    },
    {
      displayName: "Authentication",
      name: "authentication",
      type: "hidden",
      default: "body",
    },
    {
      displayName: "Auth URI Query Parameters",
      name: "authQueryParameters",
      type: "hidden",
      default: "",
    },
    {
      displayName: "Scope",
      name: "scope",
      type: "options",
      default: "posts:read",
      options: [
        { name: "Brand Kit", value: "posts:read brand:read" },
        {
          name: "Creative Jobs",
          value: "posts:read creations:write assets:read assets:write",
        },
        { name: "Client Connect", value: "posts:read channels:manage" },
        {
          name: "Manage Webhooks",
          value: "posts:read events:read webhooks:manage",
        },
        {
          name: "Creative Webhooks",
          value: "posts:read events:read webhooks:manage creations:write",
        },
        {
          name: "Channel Webhooks",
          value: "posts:read events:read webhooks:manage channels:manage",
        },
        {
          name: "Insights Webhooks",
          value: "posts:read events:read webhooks:manage insights:read",
        },
        { name: "Read Drafts", value: "posts:read" },
        { name: "Poll Events", value: "posts:read events:read" },
        {
          name: "Read Reports and Plans",
          value: "posts:read insights:read plans:read",
        },
        {
          name: "Drafts and Media",
          value: "posts:read posts:write assets:read assets:write",
        },
        {
          name: "Drafts, Media and Review",
          value: "posts:read posts:write assets:read assets:write posts:submit",
        },
        {
          name: "Publishing",
          value:
            "posts:read posts:write assets:read assets:write posts:submit posts:publish",
        },
      ],
      description:
        "Choose the smallest set of permissions registered for your client",
    },
    {
      displayName: "Workspace ID",
      name: "workspaceId",
      type: "string",
      default: "",
      required: false,
      description: "Reject requests if the authorized workspace differs",
    },
  ];
}
