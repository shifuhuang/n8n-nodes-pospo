import { field, group, id, extra, key } from "./fields";
export const clientConnect = {
  createInvite: "Create Invite Link",
  getInvite: "Get Invite",
};
export const clientFields = [
  ...group(
    "clientConnect",
    ["createInvite"],
    field(
      "platform",
      "Platform",
      "Connection platform ID enabled for this workspace",
      { required: true },
    ),
    extra(
      field(
        "clientLabel",
        "Client Label",
        "Name displayed for the intended recipient",
      ),
      field("brandNote", "Brand Note", "Message shown during onboarding"),
      field(
        "returnUrl",
        "Return URL",
        "Approved destination after authorization",
      ),
      field(
        "expiresInHours",
        "Expires in Hours",
        "Validity of the single-use invitation",
        {
          type: "number",
          default: 72,
          typeOptions: { minValue: 1, maxValue: 168 },
        },
      ),
      key,
    ),
  ),
  ...group("clientConnect", ["getInvite"], id("inviteId", "Invite ID")),
];
