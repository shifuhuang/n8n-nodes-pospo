import { group, id, pages, extra, range } from "./fields";
export const delivery = { list: "List Targets", get: "Get Target" };
export const deliveryFields = [
  ...pages("delivery"),
  ...group("delivery", ["list"], extra(...range)),
  ...group("delivery", ["get"], id("targetId", "Target ID")),
];
