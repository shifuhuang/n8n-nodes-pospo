import { group, field, id, pages, extra, key, choice, range } from "./fields";
export const review = {
  list: "List Reviews",
  get: "Get Review",
  addComment: "Add Comment",
};
export const reviewFields = [
  ...pages("review"),
  ...group(
    "review",
    ["list"],
    extra(
      choice("view", "View", "Use calendar for date filters", [
        "assigned",
        "submitted",
        "calendar",
        "publishing",
      ]),
      ...range,
    ),
  ),
  ...group("review", ["get", "addComment"], id("reviewId", "Review ID")),
  ...group(
    "review",
    ["addComment"],
    field("body", "Comment", "Discussion message for the reviewer", {
      required: true,
    }),
    extra(key, field("parentId", "Parent ID", "Message to reply to")),
  ),
];
