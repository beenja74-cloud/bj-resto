import { describe, expect, it } from "vitest";
import { refusesOfflineRegistration } from "./offline-policy";

const base = { production: true, framed: false, search: "" };
describe("offline registration boundaries", () => {
  it("never registers in development or an iframe", () => {
    expect(
      refusesOfflineRegistration({ ...base, hostname: "bjresto.com", production: false }),
    ).toBe(true);
    expect(refusesOfflineRegistration({ ...base, hostname: "bjresto.com", framed: true })).toBe(
      true,
    );
  });
  it("refuses all platform preview forms, not published custom domains", () => {
    for (const hostname of [
      "id-preview--abc.lovable.app",
      "preview-2--abc.gpt-eng.com",
      "preview-workspace--abc.gptengineer.run",
      "project--abc-dev.lovable.app",
      "sub.beta.lovable.dev",
      "sub.lovableproject-dev.com",
    ]) {
      expect(refusesOfflineRegistration({ ...base, hostname })).toBe(true);
    }
    expect(refusesOfflineRegistration({ ...base, hostname: "bjresto.com" })).toBe(false);
    expect(refusesOfflineRegistration({ ...base, hostname: "preview-v2--shop.example.com" })).toBe(
      false,
    );
  });
  it("honors the delegated hostname and explicit kill switch", () => {
    expect(
      refusesOfflineRegistration({
        ...base,
        hostname: "EDITOR.example.com",
        delegatedHostname: "editor.example.com",
      }),
    ).toBe(true);
    expect(
      refusesOfflineRegistration({ ...base, hostname: "bjresto.com", search: "?sw=off" }),
    ).toBe(true);
  });
});
