import { group, id, pages, extra, range, time, field } from "./fields";
export const insights = {
  getTarget: "Get Target Insights",
  listPosts: "List Post Insights",
};
export const insightsFields = [
  ...pages("insights", "listPosts"),
  ...group(
    "insights",
    ["listPosts"],
    extra(
      ...range,
      time("updatedSince", "Updated Since"),
      field("channelId", "Channel ID", "Restrict results to this channel"),
    ),
  ),
  ...group("insights", ["getTarget"], id("targetId", "Target ID")),
];
