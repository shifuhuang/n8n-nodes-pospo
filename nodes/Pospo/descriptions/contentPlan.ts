import { group, id } from "./fields";
export const contentPlan = {
  list: "List Plans",
  get: "Get Plan",
  preview: "Preview Plan",
};
export const planFields = group(
  "contentPlan",
  ["get", "preview"],
  id("planId", "Plan ID"),
);
