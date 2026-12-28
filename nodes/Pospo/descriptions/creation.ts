import { field, group, id, extra, key } from "./fields";
export const creation = {
  listOptions: "List Options",
  quote: "Quote",
  start: "Start Creation",
  getStatus: "Get Status",
};
export const creationFields = [
  ...group(
    "creation",
    ["quote", "start"],
    field(
      "creation",
      "Creation",
      "Original JSON request with kind (media, cards or copy) and input. Use the exact same request for quote and start.",
      { type: "json", required: true, default: "{}" },
    ),
  ),
  ...group(
    "creation",
    ["start"],
    id("quoteId", "Quote ID"),
    field("quotedCredits", "Quoted Credits", "Map credits from the quote", {
      type: "number",
      required: true,
      default: -1,
      typeOptions: { minValue: 0 },
    }),
    field(
      "maxCredits",
      "Max Credits",
      "Maximum credits authorized for this job",
      {
        type: "number",
        required: true,
        default: 0,
        typeOptions: { minValue: 0 },
      },
    ),
    field(
      "confirmed",
      "Confirmed",
      "Whether you have reviewed this quote and authorize spending credits",
      { type: "boolean", default: false },
    ),
    extra(key),
  ),
  ...group("creation", ["getStatus"], id("creationId", "Creation ID")),
];
