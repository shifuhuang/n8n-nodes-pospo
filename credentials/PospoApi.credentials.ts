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
  documentationUrl = "https://pospo.ai/docs/integrations/n8n";
  properties: INodeProperties[] = [
    {
      displayName: "Base URL",
      name: "baseUrl",
      type: "string",
      default: "https://pospo.ai/api/v1",
      required: false,
      description:
        "Trusted Pospo HTTPS API root, or HTTP on localhost for testing",
    },
    {
      displayName: "Workspace ID",
      name: "workspaceId",
      type: "string",
      default: "",
      required: false,
      description:
        "Optional safety check. Leave blank to use the API key's workspace, or enter a Workspace ID to reject mismatches.",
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
        "X-Pospo-Workspace-Id":
          "={{$credentials.workspaceId ? $credentials.workspaceId.trim() : ''}}",
      },
    },
  };
  test: ICredentialTestRequest = {
    request: {
      baseURL:
        "={{ !$credentials.baseUrl ? 'https://pospo.ai/api/v1' : /^(?:https:\\/\\/[^@/?#\\\\\\s]+|http:\\/\\/(?:localhost|127\\.0\\.0\\.1|\\[::1\\])(?::[0-9]+)?)(?:\\/[^?#\\\\\\s]*)?$/i.test($credentials.baseUrl.trim()) ? $credentials.baseUrl.trim() : '' }}",
      url: "/me",
    },
  };
}
