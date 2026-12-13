import {
  NodeConnectionTypes,
  type IPollFunctions,
  type INodeExecutionData,
  type INodeType,
  type INodeTypeDescription,
  type IDataObject,
} from "n8n-workflow";

export class PospoTrigger implements INodeType {
  description: INodeTypeDescription = {
    icon: { light: "file:pospo.svg", dark: "file:pospo-dark.svg" },
    subtitle: '={{$parameter["event"]}}',
    displayName: "Pospo Trigger",
    name: "pospoTrigger",
    group: ["trigger"],
    version: 1,
    polling: true,
    description: "Poll authorized Pospo events",
    defaults: { name: "Pospo Trigger" },
    inputs: [],
    outputs: [NodeConnectionTypes.Main],
    credentials: [{ name: "pospoApi", required: true }],
    properties: [
      {
        displayName: "Event",
        name: "event",
        type: "options",
        options: [
          {
            name: "Account Needs Attention",
            value: "connection.action_required",
          },
          { name: "Delivery Changed", value: "delivery.status_changed" },
          { name: "Insights Updated", value: "insights.updated" },
          { name: "Review Changed", value: "review.status_changed" },
          { name: "Target Changed", value: "target.status_changed" },
        ],
        default: "target.status_changed",
      },
    ],
  };
  async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
    const state = this.getWorkflowStaticData("node");
    const type = String(this.getNodeParameter("event"));
    const cursor = state[type];
    const response = await this.helpers.httpRequestWithAuthentication.call(
      this,
      "pospoApi",
      {
        url: "https://pospo.ai/api/v1/events",
        qs: { type, ...(typeof cursor === "string" ? { cursor } : {}) },
        json: true,
      },
    );
    if (this.getMode() !== "manual") state[type] = response.data.nextCursor;
    return response.data.items.length
      ? [response.data.items.map((json: IDataObject) => ({ json }))]
      : null;
  }
}
