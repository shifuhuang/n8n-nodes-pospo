import { group, picker, extra, field } from "./fields";
export const channel = {
  list: "List Channels",
  getOptions: "Get Options",
  suggestTimes: "Suggest Times",
};
export const channelFields = [
  ...group(
    "channel",
    ["getOptions", "suggestTimes"],
    picker("channelId", "Channel Name or ID", "channels"),
  ),
  ...group(
    "channel",
    ["getOptions"],
    extra(
      field("boardId", "Board ID", "Board to query"),
      field("bookmark", "Bookmark", "Continue from the previous bookmark"),
      field("pageSize", "Page Size", "Number of options per page", {
        type: "number",
        default: 25,
      }),
    ),
  ),
  ...group(
    "channel",
    ["suggestTimes"],
    extra(
      field(
        "format",
        "Destination Format",
        "Format ID to compare similar posts",
      ),
      field(
        "bufferHours",
        "Buffer Hours",
        "Hours to leave before the first slot",
        {
          type: "number",
          default: 24,
          typeOptions: { minValue: 0, maxValue: 168 },
        },
      ),
    ),
  ),
];
