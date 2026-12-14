import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import es from "../messages/es.json";

// Dotted paths of every message, e.g. "cart.title".
const keys = (messages: object, prefix = ""): string[] =>
  Object.entries(messages).flatMap(([key, value]) =>
    typeof value === "object"
      ? keys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`]
  );

// The placeholders of a message, e.g. {count} or <b>.
const placeholders = (message: string) =>
  Array.from(message.matchAll(/\{(\w+)|<(\w+)>/g)).map((m) => m[1] ?? m[2]).sort();

const get = (messages: object, path: string) =>
  path.split(".").reduce((node: any, key) => node[key], messages) as string;

describe("translations", () => {
  it("have the same keys in every language", () => {
    expect(keys(es).sort()).toEqual(keys(en).sort());
  });

  it("use the same placeholders in every language", () => {
    for (const key of keys(en))
      expect(placeholders(get(es, key)), key).toEqual(placeholders(get(en, key)));
  });

  it("have no empty messages", () => {
    for (const key of keys(es)) expect(get(es, key).trim(), key).not.toBe("");
  });
});
