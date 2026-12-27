import assert from "node:assert/strict";
import test from "node:test";
import { ownsReferralCode } from "../features/perps/lib/referralOwner.ts";

const owner = "0x" + "aB".repeat(20);
const trader = "0x" + "cd".repeat(20);

test("the configured code creator is exempt regardless of address casing", () => {
  assert.equal(ownsReferralCode(owner, "DEX", owner.toLowerCase()), true);
  assert.equal(ownsReferralCode(trader, "DEX", owner), false);
});

test("a wallet summary can confirm ownership when the creator field is absent", () => {
  assert.equal(ownsReferralCode(owner, "DEX", undefined, " dex "), true);
  assert.equal(ownsReferralCode(owner, "DEX", undefined, "OTHER"), false);
  assert.equal(ownsReferralCode(owner, "DEX"), false);
});

test("a conflicting summary or missing code cannot override the creator lookup", () => {
  assert.equal(ownsReferralCode(trader, "DEX", owner, "DEX"), false);
  assert.equal(ownsReferralCode(owner, "", owner), false);
});
