import { creation, creationFields } from "./creation";
import { clientConnect, clientFields } from "./clientConnect";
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
  brandKit: { get: "Get Brand Kit" },
  channel,
  clientConnect,
  contentPlan,
  creation,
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
        value === "brandKit"
          ? "Brand Kit"
          : value === "clientConnect"
            ? "Client Connect"
            : value === "creation"
              ? "AI Creative"
              : value === "contentPlan"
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
  ...creationFields,
  ...clientFields,
  ...assetFields,
  ...postFields,
  ...reviewFields,
  ...deliveryFields,
  ...insightsFields,
  ...planFields,
];
