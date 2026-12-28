import type { INodeProperties } from "n8n-workflow";
export function field(
  name: string,
  displayName: string,
  description: string,
  overrides: Partial<INodeProperties> = {},
): INodeProperties {
  return {
    name,
    displayName,
    description,
    type: "string",
    default: "",
    ...overrides,
  };
}
export const id = (name: string, label: string) =>
  field(name, label, "Identifier returned by Pospo for the selected record", {
    required: true,
  });
export const time = (name: string, label: string) =>
  field(name, label, "ISO 8601 date and time with a time zone", {
    type: "dateTime",
  });
export const picker = (
  name: string,
  label: string,
  method: string,
  multi = false,
) =>
  field(
    name,
    label,
    'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
    {
      type: multi ? "multiOptions" : "options",
      default: multi ? [] : "",
      typeOptions: { loadOptionsMethod: method },
      required: !multi,
    },
  );
export const choice = (
  name: string,
  label: string,
  description: string,
  values: string[],
) =>
  field(name, label, description, {
    type: "options",
    options: values.map((value) => ({
      name: value[0].toUpperCase() + value.slice(1),
      value,
    })),
    default: values[0],
  });
export function group(
  resource: string,
  operations: string[],
  ...fields: INodeProperties[]
) {
  return fields.map((f) => ({
    ...f,
    displayOptions: {
      show: {
        "@version": [2],
        resource: [resource],
        operation: operations,
        ...f.displayOptions?.show,
      },
    },
  }));
}
export const key = field(
  "idempotencyKey",
  "Idempotency Key",
  "Reuse only for identical retries. Leave empty for an execution-specific key.",
);
export const extra = (...options: INodeProperties[]) =>
  field(
    "additionalFields",
    "Additional Fields",
    "Optional settings for this operation",
    { type: "collection", placeholder: "Add Field", default: {}, options },
  );
export const range = [time("from", "From"), time("to", "To")];
export const pages = (resource: string, operation = "list") =>
  group(
    resource,
    [operation],
    field(
      "returnAll",
      "Return All",
      "Whether to return all results or only up to a given limit",
      { type: "boolean", default: false },
    ),
    field("limit", "Limit", "Max number of results to return", {
      type: "number",
      default: 50,
      typeOptions: { minValue: 1 },
      displayOptions: { show: { returnAll: [false] } },
    }),
  );
