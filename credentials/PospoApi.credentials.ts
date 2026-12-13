import type {
  IAuthenticateGeneric,
  ICredentialTestRequest,
  ICredentialType,
  INodeProperties,
} from "n8n-workflow";

export class PospoApi implements ICredentialType {
  icon = "file:../nodes/Pospo/pospo.svg" as const;
  name = "pospoApi";
  displayName = "Pospo API";
  documentationUrl = "https://pospo.ai/developer-resources/integrations.md";
  properties: INodeProperties[] = [
    {
      displayName: "Workspace ID",
      name: "workspaceId",
      type: "string",
      default: "",
      required: true,
    },
    {
      displayName: "API Key",
      name: "apiKey",
      type: "string",
      typeOptions: { password: true },
      default: "",
      required: true,
    },
  ];
  authenticate: IAuthenticateGeneric = {
    type: "generic",
    properties: {
      headers: {
        Authorization: "=Bearer {{$credentials.apiKey}}",
        "X-Pospo-Workspace-Id": "={{$credentials.workspaceId}}",
      },
    },
  };
  test: ICredentialTestRequest = {
    request: { baseURL: "https://pospo.ai/api/v1", url: "/me" },
  };
}
