import assert from "node:assert/strict";
import test from "node:test";
import { failureReason, batchFailureReason } from "../features/perps/lib/failureReason.ts";

test("prefer trading service reasons over HTTP errors", () => {
  const error = { message: "Request failed with status code 400", response: { data: { error: "INSUFFICIENT_MARGIN" } } };
  assert.equal(failureReason(error), "Insufficient margin");
  assert.equal(failureReason(new Error("Invalid limit price")), "Invalid limit price");
});

test("show concise wallet errors without diagnostic payloads", () => {
  assert.equal(failureReason({ shortMessage: "User rejected request", message: "More details" }), "User rejected request");
  assert.equal(failureReason("Rejected\nRequest: confidential"), "Rejected");
  assert.equal(failureReason({ config: { headers: {} } }), undefined);
  assert.equal(failureReason("Authorization: Bearer secret"), undefined);
});

test("batch errors summarize distinct failed actions", () => {
  const failed = reason => ({ status: "rejected", reason });
  assert.equal(batchFailureReason([{ status: "fulfilled" }, failed("Expired"), failed("Expired"), failed("Rejected")]), "Expired · Rejected");
});
