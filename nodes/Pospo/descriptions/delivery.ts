import { group, id, pages, field, key, extra, range } from "./fields";
export const delivery = {
  list: "List Targets",
  get: "Get Target",
  retry: "Retry Attempt",
  reconcile: "Reconcile Attempt",
};
export const deliveryFields = [
  ...pages("delivery"),
  ...group("delivery", ["list"], extra(...range)),
  ...group(
    "delivery",
    ["get", "retry", "reconcile"],
    id("targetId", "Target ID"),
  ),
  ...group(
    "delivery",
    ["retry", "reconcile"],
    id("attemptId", "Attempt ID"),
    extra(key),
  ),
  ...group(
    "delivery",
    ["retry"],
    field(
      "confirmed",
      "Confirmed",
      "Whether you verified the failed attempt and authorize another delivery",
      { type: "boolean", default: false },
    ),
  ),
];
