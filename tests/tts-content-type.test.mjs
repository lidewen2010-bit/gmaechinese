import test from "node:test";
import assert from "node:assert/strict";
import { isAudioContentType, isGatewayPaymentError } from "../functions/api/tts.js";

test("accepts MP3 content types returned by Mandarin TTS", () => {
  assert.equal(isAudioContentType("audio/mpeg"), true);
  assert.equal(isAudioContentType("Audio/MPEG"), true);
  assert.equal(isAudioContentType("audio/mpeg; charset=binary"), true);
});

test("rejects non-audio responses", () => {
  assert.equal(isAudioContentType("application/json"), false);
  assert.equal(isAudioContentType("text/html"), false);
  assert.equal(isAudioContentType(""), false);
  assert.equal(isAudioContentType(null), false);
});

test("recognizes an AI Gateway HTTP 402 response", () => {
  assert.equal(isGatewayPaymentError({ status: 402, message: "Request rejected" }), true);
});

test("recognizes a payment_defaulted gateway error", () => {
  assert.equal(isGatewayPaymentError(new Error("payment_defaulted")), true);
  assert.equal(isGatewayPaymentError(new Error("Insufficient unified billing balance")), true);
});

test("does not label unrelated model errors as billing errors", () => {
  assert.equal(isGatewayPaymentError({ status: 503, message: "Model unavailable" }), false);
});
