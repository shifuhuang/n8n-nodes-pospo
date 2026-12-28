import { group, id, pages, extra, range, time, field } from "./fields";
export const insights = {
  getTarget: "Get Target Insights",
  getChannel: "Get Channel Insights",
  listPosts: "List Post Insights",
};
export const insightsFields = [
  ...group(
    "insights",
    ["getChannel"],
    id("channelId", "Channel ID"),
    extra(...range),
  ),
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
