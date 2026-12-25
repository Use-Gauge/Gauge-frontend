import assert from "node:assert/strict";
import { test } from "node:test";
import { amount, largest, percent, steps } from "../src/decimal.ts";

test("a fraction becomes a signed percentage", () => {
  const expected: Record<string, string> = {
    "0.0123400": "+1.23%", "-0.0571909": "\u22125.72%", "1": "+100.00%", "-1": "\u2212100.00%",
    "12.3456": "+1,234.56%", "0.00005": "+0.01%", "0.1": "+10.00%",
  };
  for (const [value, shown] of Object.entries(expected)) assert.equal(percent(value), shown, value);
});

test("only a true zero is shown as zero", () => {
  assert.equal(percent("0"), "0.00%");
  assert.equal(percent("0.0000000"), "0.00%");
  assert.equal(percent("0.0000001"), "+under 0.01%");
  assert.equal(percent("-0.0000499"), "\u2212under 0.01%");
});

test("digits a float would lose are kept", () => {
  assert.equal(amount("873148035084.8922752"), "873,148,035,084");
  assert.equal(percent("90071992547409.930001"), "+9,007,199,254,740,993.00%");
});

test("small amounts keep their digits", () => {
  assert.equal(amount("0.0000137"), "0.0000137");
  assert.equal(amount("999.5000000"), "999.5");
  assert.equal(amount("1000.9"), "1,000");
  assert.equal(amount("0"), "0");
});

test("anything that is not a plain decimal is refused", () => {
  for (const bad of ["", "NaN", "1e5", "0x10", "1,000", " 1", "1.", ".5", "--1"]) {
    assert.throws(() => percent(bad), /not a decimal/, JSON.stringify(bad));
    assert.throws(() => amount(bad), /not a decimal/, JSON.stringify(bad));
  }
});

test("bars are to scale, and nothing visible is drawn for zero", () => {
  assert.equal(steps("-0.05", "0.1", 100), 50);
  assert.equal(steps("0.10", "0.1", 100), 100);
  assert.equal(steps("0", "0.1", 100), 0);
  assert.equal(steps("0.0000001", "0.1", 100), 1);
  assert.equal(steps("0.1", "0", 100), 0);
});

test("the largest is the furthest from zero", () => {
  assert.equal(largest(["0.01", "-0.2", "0.1999999"]), "-0.2");
  assert.equal(largest([]), "0");
});
