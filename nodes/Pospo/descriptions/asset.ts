import { group, field, id, pages, extra, key, choice } from "./fields";
export const asset = {
  list: "List Assets",
  get: "Get Asset",
  uploadBinary: "Upload Binary",
  importUrl: "Import URL",
  getImportStatus: "Get Import Status",
};
export const assetFields = [
  ...pages("asset"),
  ...group("asset", ["get"], id("assetId", "Asset ID")),
  ...group("asset", ["getImportStatus"], id("importId", "Import ID")),
  ...group(
    "asset",
    ["uploadBinary"],
    field(
      "binaryPropertyName",
      "Input Binary Field",
      "Name of the incoming binary field",
      { default: "data", required: true },
    ),
    field("filename", "Filename", "Override the input file name"),
    choice("uploadMode", "Upload Mode", "Auto uses multipart above 8 MiB", [
      "auto",
      "direct",
      "multipart",
    ]),
  ),
  ...group(
    "asset",
    ["importUrl"],
    field("url", "URL", "Public HTTPS image or video URL", { required: true }),
    choice(
      "kind",
      "Media Type",
      "Select video for MP4 or MOV URLs without an extension",
      ["auto", "image", "video"],
    ),
    field(
      "waitForCompletion",
      "Wait for Completion",
      "Whether to wait for a video import to finish",
      { type: "boolean", default: false },
    ),
    field(
      "maxWait",
      "Max Wait (Seconds)",
      "Maximum time to wait for a video import",
      {
        type: "number",
        default: 60,
        typeOptions: { minValue: 1, maxValue: 600 },
        displayOptions: { show: { waitForCompletion: [true] } },
      },
    ),
  ),
  ...group("asset", ["uploadBinary", "importUrl"], extra(key)),
];
