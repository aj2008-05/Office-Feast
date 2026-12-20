import { describe, expect, it } from "vitest";
import {
  extractHrSessionFromAccessToken,
  sanitizeReturnPath,
} from "../../auth/cognitoClient.js";

function makeFakeJwt(payloadObj) {
  const encode = (obj) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${encode({ alg: "RS256", typ: "JWT" })}.${encode(payloadObj)}.sig`;
}

describe("Cognito token guard & redirect safety rules (ARCHITECTURE §2.6)", () => {
  it("accepts a Cognito access token with HR group membership", () => {
    const token = makeFakeJwt({
      token_use: "access",
      sub: "hr-user-1",
      username: "meera.nair",
      "cognito:groups": ["HR"],
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    const session = extractHrSessionFromAccessToken(token);
    expect(session.accessToken).toBe(token);
    expect(session.user.username).toBe("meera.nair");
    expect(session.user.groups).toContain("HR");
  });

  it("rejects Cognito ID tokens even if groups are present", () => {
    const idToken = makeFakeJwt({
      token_use: "id",
      sub: "hr-user-1",
      "cognito:groups": ["HR"],
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    expect(() => extractHrSessionFromAccessToken(idToken)).toThrow(/access tokens/i);
  });

  it("rejects already-expired Cognito access tokens with 401", () => {
    const expiredToken = makeFakeJwt({
      token_use: "access",
      sub: "hr-user-1",
      "cognito:groups": ["HR"],
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    let caught = null;
    try {
      extractHrSessionFromAccessToken(expiredToken);
    } catch (err) {
      caught = err;
    }
    expect(caught).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });

  it("rejects access tokens outside the HR group with status 403 FORBIDDEN", () => {
    const nonHrToken = makeFakeJwt({
      token_use: "access",
      sub: "emp-1",
      "cognito:groups": ["Employees"],
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    let caught = null;
    try {
      extractHrSessionFromAccessToken(nonHrToken);
    } catch (err) {
      caught = err;
    }
    expect(caught).toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("prevents open redirects by sanitising returnTo paths", () => {
    expect(sanitizeReturnPath("/hr/events/event_1")).toBe("/hr/events/event_1");
    expect(sanitizeReturnPath("https://evil.example")).toBe("/hr/events");
    expect(sanitizeReturnPath("//evil.example/hr")).toBe("/hr/events");
    expect(sanitizeReturnPath("/register/event_1")).toBe("/hr/events");
  });
});
