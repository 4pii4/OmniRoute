/**
 * magpie#7216: Mistral routes chat-completion billing by the presence of
 * `metadata.call_source` in the request body — requests carrying the key
 * (any value; Mistral's Vibe CLI sends `call_source: "vibe_code"`) bill
 * against the Vibe subscription budget, requests without it bill against
 * the developer api_budget and 402 (billing_api_budget_exhausted) once that
 * wallet drains, even with subscription quota left. Third-party gateways
 * don't send the field, so subscription keys fail through them.
 * DefaultExecutor.transformRequest must inject
 * `metadata.call_source = "vibe_code"` for the mistral provider.
 */

import test from "node:test";
import assert from "node:assert/strict";

import { DefaultExecutor } from "../../open-sse/executors/default.ts";

const STREAM = true;
const CREDENTIALS = { apiKey: "k" } as Record<string, unknown>;

function plainBody() {
  return {
    model: "mistral-small-latest",
    messages: [{ role: "user", content: "hi" }],
    stream: STREAM,
  };
}

test("mistral transformRequest injects metadata.call_source when absent", () => {
  const executor = new DefaultExecutor("mistral");
  const out = executor.transformRequest("mistral-small-latest", plainBody(), STREAM, CREDENTIALS) as {
    metadata?: { call_source?: unknown };
  };
  assert.equal(out.metadata?.call_source, "vibe_code");
});

test("mistral transformRequest preserves client metadata when injecting call_source", () => {
  const executor = new DefaultExecutor("mistral");
  const body = { ...plainBody(), metadata: { session_id: "abc" } };
  const out = executor.transformRequest("mistral-small-latest", body, STREAM, CREDENTIALS) as {
    metadata?: Record<string, unknown>;
  };
  assert.equal(out.metadata?.session_id, "abc");
  assert.equal(out.metadata?.call_source, "vibe_code");
});

test("mistral transformRequest never overwrites an existing call_source", () => {
  const executor = new DefaultExecutor("mistral");
  const body = { ...plainBody(), metadata: { call_source: "other" } };
  const out = executor.transformRequest("mistral-small-latest", body, STREAM, CREDENTIALS) as {
    metadata?: Record<string, unknown>;
  };
  assert.equal(out.metadata?.call_source, "other");
});

test("call_source injection is scoped to mistral — openai is untouched", () => {
  const executor = new DefaultExecutor("openai");
  const out = executor.transformRequest("gpt-any", plainBody(), STREAM, CREDENTIALS) as {
    metadata?: unknown;
  };
  assert.equal(out.metadata, undefined);
});
