import { expect, test } from "vitest";
// @ts-expect-error plain JS module of the extension
import { buildAllowedRequest } from "../dist-ext/vot-extension-chrome/request-policy.js";

test.each([
  "http://127.0.0.1:9911/",
  "http://192.168.1.1/",
  "https://example.com/",
  "http://translate.googleapis.com/translate_a/t",
  "https://translate.googleapis.com:8443/translate_a/t",
  "https://translate.googleapis.com.example.com/translate_a/t",
  "https://translate.googleapis.com@example.com/translate_a/t",
  "https://translate.google.com/other",
  "https://constructor/",
  "file:///etc/passwd",
  "nonsense",
  undefined,
])("refuses %s", (url) => {
  expect(buildAllowedRequest({ url })).toBeNull();
});

test("refuses methods other than GET and POST", () => {
  const url = "https://translate.googleapis.com/translate_a/t";
  expect(buildAllowedRequest({ url, method: "PUT" })).toBeNull();
});

test("keeps a translation request but drops foreign headers", () => {
  const request = buildAllowedRequest({
    url: "https://translate.googleapis.com/translate_a/t?sl=en",
    method: "POST",
    headers: { "Content-Type": "text/plain", Authorization: "secret" },
    body: "q=hi",
  });

  expect(request).toEqual({
    url: "https://translate.googleapis.com/translate_a/t?sl=en",
    init: {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      credentials: "omit",
      redirect: "error",
      body: "q=hi",
    },
  });
});
