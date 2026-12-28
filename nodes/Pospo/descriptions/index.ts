import type { INodeProperties } from "n8n-workflow";
import { account } from "./account";
import { asset, assetFields } from "./asset";
import { channel, channelFields } from "./channel";
import { contentPlan, planFields } from "./contentPlan";
import { delivery, deliveryFields } from "./delivery";
import { insights, insightsFields } from "./insights";
import { post, postFields } from "./post";
import { review, reviewFields } from "./review";
export const resources = {
  account,
  asset,
  channel,
  contentPlan,
  delivery,
  insights,
  post,
  review,
};
export const v2Properties: INodeProperties[] = [
  {
    displayName: "Resource",
    name: "resource",
    type: "options",
    noDataExpression: true,
    default: "post",
    displayOptions: { show: { "@version": [2] } },
    options: Object.keys(resources).map((value) => ({
      value,
      name:
        value === "contentPlan"
          ? "Content Plan"
          : value[0].toUpperCase() + value.slice(1),
    })),
  },
  ...Object.entries(resources).map(([resource, ops]): INodeProperties => {
    const defaultOperation = Object.keys(ops)[0];
    return {
      displayName: "Operation",
      name: "operation",
      type: "options",
      noDataExpression: true,
      default: defaultOperation,
      displayOptions: { show: { "@version": [2], resource: [resource] } },
      options: Object.entries(ops).map(([value, name]) => ({
        name,
        value,
        action: name,
      })),
    };
  }),
  ...channelFields,
  ...assetFields,
  ...postFields,
  ...reviewFields,
  ...deliveryFields,
  ...insightsFields,
  ...planFields,
];
