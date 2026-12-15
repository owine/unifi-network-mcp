import { describe, it, expect, beforeEach } from "vitest";
import { z } from "zod";
import { createMockServer, createMockClient, mockFn, parseInputSchema } from "./_helpers.js";
import { registerHotspotTools } from "../../src/tools/hotspot.js";
import { looseOutput } from "../../src/utils/output-schemas.js";

describe("registerHotspotTools", () => {
  let server: ReturnType<typeof createMockServer>["server"];
  let handlers: ReturnType<typeof createMockServer>["handlers"];
  let configs: ReturnType<typeof createMockServer>["configs"];
  let client: ReturnType<typeof createMockClient>;

  beforeEach(() => {
    const mock = createMockServer();
    server = mock.server;
    handlers = mock.handlers;
    configs = mock.configs;
    client = createMockClient();
  });

  describe("read-only mode", () => {
    beforeEach(() => {
      registerHotspotTools(server, client, true);
    });

    it("should register read tools when readOnly=true", () => {
      expect(handlers.has("unifi_list_vouchers")).toBe(true);
      expect(handlers.has("unifi_get_voucher")).toBe(true);
    });

    it("should not register write tools when readOnly=true", () => {
      expect(handlers.has("unifi_create_voucher")).toBe(false);
      expect(handlers.has("unifi_delete_voucher")).toBe(false);
      expect(handlers.has("unifi_bulk_delete_vouchers")).toBe(false);
    });
  });

  describe("read-write mode", () => {
    beforeEach(() => {
      registerHotspotTools(server, client, false);
    });

    it("should register all tools when readOnly=false", () => {
      expect(handlers.has("unifi_list_vouchers")).toBe(true);
      expect(handlers.has("unifi_get_voucher")).toBe(true);
      expect(handlers.has("unifi_create_voucher")).toBe(true);
      expect(handlers.has("unifi_delete_voucher")).toBe(true);
      expect(handlers.has("unifi_bulk_delete_vouchers")).toBe(true);
    });
  });

  describe("unifi_list_vouchers", () => {
    beforeEach(() => {
      registerHotspotTools(server, client);
    });

    it("should register the tool", () => {
      expect(handlers.has("unifi_list_vouchers")).toBe(true);
    });

    it("should have correct annotations", () => {
      const config = configs.get("unifi_list_vouchers");
      expect(config?.annotations.readOnlyHint).toBe(true);
      expect(config?.annotations.destructiveHint).toBe(false);
    });

    it("should return success with default parameters", async () => {
      const mockData = [{ id: "v1", code: "ABC123" }];
      mockFn(client, "get").mockResolvedValue(mockData);

      const handler = handlers.get("unifi_list_vouchers");
      const result = await handler({ siteId: "site1" });

      expect(mockFn(client, "get")).toHaveBeenCalledWith(
        "/sites/site1/hotspot/vouchers"
      );
      expect(result.content).toBeDefined();
      expect(result.content[0].text).toContain("v1");
      expect(result.isError).toBeUndefined();
    });

    it("should use default offset and limit in query", async () => {
      const mockData: unknown[] = [];
      mockFn(client, "get").mockResolvedValue(mockData);

      const handler = handlers.get("unifi_list_vouchers");
      // Zod defaults (offset=0, limit=100) are applied by MCP SDK before handler;
      // in tests we call the handler directly so we pass them explicitly.
      await handler({ siteId: "site1", offset: 0, limit: 100 });

      expect(mockFn(client, "get")).toHaveBeenCalledWith(
        "/sites/site1/hotspot/vouchers?offset=0&limit=100"
      );
    });

    it("should pass custom offset and limit to query", async () => {
      const mockData: unknown[] = [];
      mockFn(client, "get").mockResolvedValue(mockData);

      const handler = handlers.get("unifi_list_vouchers");
      await handler({ siteId: "site1", offset: 20, limit: 50 });

      expect(mockFn(client, "get")).toHaveBeenCalledWith(
        "/sites/site1/hotspot/vouchers?offset=20&limit=50"
      );
    });

    it("should pass filter to query", async () => {
      const mockData: unknown[] = [];
      mockFn(client, "get").mockResolvedValue(mockData);

      const handler = handlers.get("unifi_list_vouchers");
      await handler({ siteId: "site1", filter: "expired.eq(true)" });

      expect(mockFn(client, "get")).toHaveBeenCalledWith(
        "/sites/site1/hotspot/vouchers?filter=expired.eq%28true%29"
      );
    });

    it("should return error when client fails", async () => {
      const testError = new Error("API error");
      mockFn(client, "get").mockRejectedValue(testError);

      const handler = handlers.get("unifi_list_vouchers");
      const result = await handler({ siteId: "site1" });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("API error");
    });
  });

  describe("unifi_get_voucher", () => {
    beforeEach(() => {
      registerHotspotTools(server, client);
    });

    it("should register the tool", () => {
      expect(handlers.has("unifi_get_voucher")).toBe(true);
    });

    it("should have correct annotations", () => {
      const config = configs.get("unifi_get_voucher");
      expect(config?.annotations.readOnlyHint).toBe(true);
      expect(config?.annotations.destructiveHint).toBe(false);
    });

    it("should return success with site and voucher ids", async () => {
      const mockData = { id: "v1", code: "ABC123", expired: false };
      mockFn(client, "get").mockResolvedValue(mockData);

      const handler = handlers.get("unifi_get_voucher");
      const result = await handler({ siteId: "site1", voucherId: "v1" });

      expect(mockFn(client, "get")).toHaveBeenCalledWith(
        "/sites/site1/hotspot/vouchers/v1"
      );
      expect(result.content[0].text).toContain("ABC123");
      expect(result.isError).toBeUndefined();
    });

    it("should return error when client fails", async () => {
      const testError = new Error("Not found");
      mockFn(client, "get").mockRejectedValue(testError);

      const handler = handlers.get("unifi_get_voucher");
      const result = await handler({ siteId: "site1", voucherId: "v1" });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("Not found");
    });
  });

  describe("unifi_create_voucher", () => {
    beforeEach(() => {
      registerHotspotTools(server, client);
    });

    it("should register the tool", () => {
      expect(handlers.has("unifi_create_voucher")).toBe(true);
    });

    it("should have correct annotations", () => {
      const config = configs.get("unifi_create_voucher");
      expect(config?.annotations.readOnlyHint).toBe(false);
      expect(config?.annotations.destructiveHint).toBe(false);
      expect(config?.annotations.idempotentHint).toBe(false);
    });

    it("should return success with minimal parameters", async () => {
      const mockData = { id: "v-new", code: "XYZ789" };
      mockFn(client, "post").mockResolvedValue(mockData);

      const handler = handlers.get("unifi_create_voucher");
      const result = await handler({
        siteId: "site1",
        name: "Guest vouchers",
        timeLimitMinutes: 60,
      });

      expect(mockFn(client, "post")).toHaveBeenCalledWith(
        "/sites/site1/hotspot/vouchers",
        { name: "Guest vouchers", timeLimitMinutes: 60 }
      );
      expect(result.content[0].text).toContain("v-new");
      expect(result.isError).toBeUndefined();
    });

    it("should include count when provided", async () => {
      mockFn(client, "post").mockResolvedValue({ id: "v-new" });

      const handler = handlers.get("unifi_create_voucher");
      await handler({
        siteId: "site1",
        name: "Guest vouchers",
        timeLimitMinutes: 60,
        count: 10,
      });

      expect(mockFn(client, "post")).toHaveBeenCalledWith(
        "/sites/site1/hotspot/vouchers",
        expect.objectContaining({ count: 10 })
      );
    });

    it("should include all optional parameters when provided", async () => {
      mockFn(client, "post").mockResolvedValue({ id: "v-new" });

      const handler = handlers.get("unifi_create_voucher");
      await handler({
        siteId: "site1",
        name: "Premium vouchers",
        timeLimitMinutes: 1440,
        count: 5,
        authorizedGuestLimit: 3,
        dataUsageLimitMBytes: 1024,
        rxRateLimitKbps: 10000,
        txRateLimitKbps: 5000,
      });

      expect(mockFn(client, "post")).toHaveBeenCalledWith(
        "/sites/site1/hotspot/vouchers",
        {
          name: "Premium vouchers",
          timeLimitMinutes: 1440,
          count: 5,
          authorizedGuestLimit: 3,
          dataUsageLimitMBytes: 1024,
          rxRateLimitKbps: 10000,
          txRateLimitKbps: 5000,
        }
      );
    });

    it("should return dryRun preview when dryRun=true", async () => {
      const handler = handlers.get("unifi_create_voucher");
      const result = await handler({
        siteId: "site1",
        name: "Guest vouchers",
        timeLimitMinutes: 60,
        dryRun: true,
      });

      expect(mockFn(client, "post")).not.toHaveBeenCalled();
      expect(result.content[0].text).toContain("dryRun");
      expect(result.content[0].text).toContain("POST");
      expect(result.content[0].text).toContain("/sites/site1/hotspot/vouchers");
    });

    it("should return error when client fails", async () => {
      const testError = new Error("Create failed");
      mockFn(client, "post").mockRejectedValue(testError);

      const handler = handlers.get("unifi_create_voucher");
      const result = await handler({
        siteId: "site1",
        name: "Guest vouchers",
        timeLimitMinutes: 60,
      });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("Create failed");
    });
  });

  describe("unifi_delete_voucher", () => {
    beforeEach(() => {
      registerHotspotTools(server, client);
    });

    it("should register the tool", () => {
      expect(handlers.has("unifi_delete_voucher")).toBe(true);
    });

    it("should have correct annotations", () => {
      const config = configs.get("unifi_delete_voucher");
      expect(config?.annotations.readOnlyHint).toBe(false);
      expect(config?.annotations.destructiveHint).toBe(true);
    });

    it("should return success when client.delete succeeds", async () => {
      const mockData = { deleted: true };
      mockFn(client, "delete").mockResolvedValue(mockData);

      const handler = handlers.get("unifi_delete_voucher");
      const result = await handler({
        siteId: "site1",
        voucherId: "v1",
        confirm: true,
      });

      expect(mockFn(client, "delete")).toHaveBeenCalledWith(
        "/sites/site1/hotspot/vouchers/v1"
      );
      expect(result.isError).toBeUndefined();
    });

    it("should return dryRun preview when dryRun=true", async () => {
      const handler = handlers.get("unifi_delete_voucher");
      const result = await handler({
        siteId: "site1",
        voucherId: "v1",
        dryRun: true,
        confirm: true,
      });

      expect(mockFn(client, "delete")).not.toHaveBeenCalled();
      expect(result.content[0].text).toContain("dryRun");
      expect(result.content[0].text).toContain("DELETE");
      expect(result.content[0].text).toContain(
        "/sites/site1/hotspot/vouchers/v1"
      );
    });

    it("should return error when client fails", async () => {
      const testError = new Error("Delete failed");
      mockFn(client, "delete").mockRejectedValue(testError);

      const handler = handlers.get("unifi_delete_voucher");
      const result = await handler({
        siteId: "site1",
        voucherId: "v1",
        confirm: true,
      });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("Delete failed");
    });

    it("should return error when confirm is not provided", async () => {
      const handler = handlers.get("unifi_delete_voucher");
      const result = await handler({
        siteId: "site1",
        voucherId: "v1",
      });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("requires explicit confirmation");
    });

    it("should return error when confirm is false", async () => {
      const handler = handlers.get("unifi_delete_voucher");
      const result = await handler({
        siteId: "site1",
        voucherId: "v1",
        confirm: false,
      });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("requires explicit confirmation");
    });
  });

  describe("unifi_bulk_delete_vouchers", () => {
    beforeEach(() => {
      registerHotspotTools(server, client);
    });

    it("should register the tool", () => {
      expect(handlers.has("unifi_bulk_delete_vouchers")).toBe(true);
    });

    it("should have correct annotations", () => {
      const config = configs.get("unifi_bulk_delete_vouchers");
      expect(config?.annotations.readOnlyHint).toBe(false);
      expect(config?.annotations.destructiveHint).toBe(true);
    });

    it("should return error when confirm is not true", async () => {
      const handler = handlers.get("unifi_bulk_delete_vouchers");
      const result = await handler({
        siteId: "site1",
        filter: "expired.eq(true)",
      });

      expect(mockFn(client, "delete")).not.toHaveBeenCalled();
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("confirmation");
      expect(result.content[0].text).toContain("confirm: true");
    });

    it("should return error when confirm is false", async () => {
      const handler = handlers.get("unifi_bulk_delete_vouchers");
      const result = await handler({
        siteId: "site1",
        filter: "expired.eq(true)",
        confirm: false,
      });

      expect(mockFn(client, "delete")).not.toHaveBeenCalled();
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("confirmation");
    });

    it("should succeed when confirm=true and delete client succeeds", async () => {
      const mockData = { deleted: 5 };
      mockFn(client, "delete").mockResolvedValue(mockData);

      const handler = handlers.get("unifi_bulk_delete_vouchers");
      const result = await handler({
        siteId: "site1",
        filter: "expired.eq(true)",
        confirm: true,
      });

      expect(mockFn(client, "delete")).toHaveBeenCalledWith(
        "/sites/site1/hotspot/vouchers?filter=expired.eq%28true%29"
      );
      expect(result.content[0].text).toContain("5");
      expect(result.isError).toBeUndefined();
    });

    it("should return dryRun preview when dryRun=true and confirm=true", async () => {
      const handler = handlers.get("unifi_bulk_delete_vouchers");
      const result = await handler({
        siteId: "site1",
        filter: "expired.eq(true)",
        confirm: true,
        dryRun: true,
      });

      expect(mockFn(client, "delete")).not.toHaveBeenCalled();
      expect(result.content[0].text).toContain("dryRun");
      expect(result.content[0].text).toContain("DELETE");
      expect(result.content[0].text).toContain(
        "/sites/site1/hotspot/vouchers?filter=expired.eq%28true%29"
      );
    });

    it("should preview without confirm, since a dry run deletes nothing", async () => {
      const handler = handlers.get("unifi_bulk_delete_vouchers");
      const result = await handler({
        siteId: "site1",
        filter: "expired.eq(true)",
        dryRun: true,
      });

      expect(mockFn(client, "delete")).not.toHaveBeenCalled();
      expect(result.isError).toBeUndefined();
      expect(result.structuredContent).toMatchObject({ dryRun: true });
    });

    it("should pass filter with correct query format", async () => {
      mockFn(client, "delete").mockResolvedValue({ deleted: 3 });

      const handler = handlers.get("unifi_bulk_delete_vouchers");
      await handler({
        siteId: "site1",
        filter: "name.like(guest*)",
        confirm: true,
      });

      expect(mockFn(client, "delete")).toHaveBeenCalledWith(
        "/sites/site1/hotspot/vouchers?filter=name.like%28guest*%29"
      );
    });

    it("should return error when client fails", async () => {
      const testError = new Error("Delete failed");
      mockFn(client, "delete").mockRejectedValue(testError);

      const handler = handlers.get("unifi_bulk_delete_vouchers");
      const result = await handler({
        siteId: "site1",
        filter: "expired.eq(true)",
        confirm: true,
      });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("Delete failed");
    });
  });
});

describe("voucher input bounds", () => {
  const { server, configs } = createMockServer();
  registerHotspotTools(server, createMockClient(), false);

  it("lists 25 vouchers by default, like the other list tools", () => {
    expect(parseInputSchema(configs, "unifi_list_vouchers").parse({ siteId: "site1" }).limit).toBe(25);
  });

  it.each(["", "   "])("rejects bulk delete with a blank filter %j", (filter) => {
    expect(parseInputSchema(configs, "unifi_bulk_delete_vouchers").safeParse({ siteId: "site1", filter }).success).toBe(false);
  });
});

describe("hotspot guest tools", () => {
  const SITE = "site1";
  const GUEST = "497f6eca-6276-4993-bfeb-53cbbbba6f08";
  // The 11.2.48 docs response sample for a guest.
  const guest = {
    id: GUEST,
    macAddress: "ba:42:8b:0d:f4:9c",
    authorization: {
      authorizedAt: "2019-08-24T14:15:22Z",
      authorizationMethod: "VOUCHER",
      expiresAt: "2019-08-24T14:15:22Z",
      voucherId: "6cb0661e-2e4e-4995-b716-8eb270216a9e",
      dataUsageLimitMBytes: 1024,
      rxRateLimitKbps: 1000,
      txRateLimitKbps: 1000,
      usage: { durationSec: 0, rxBytes: 0, txBytes: 0, bytes: 0 },
    },
    guestDetails: { roomNumber: 101, firstName: "Jane", lastName: "Doe", email: "jane.doe@example.com" },
    personalWifiPassword: { ssid: "Hotel Guests", chosenByGuest: false, password: "test-guest-password-fixture" },
  };

  let handlers: ReturnType<typeof createMockServer>["handlers"];
  let configs: ReturnType<typeof createMockServer>["configs"];
  let client: ReturnType<typeof createMockClient>;

  beforeEach(() => {
    const mock = createMockServer();
    handlers = mock.handlers;
    configs = mock.configs;
    client = createMockClient();
    registerHotspotTools(mock.server, client, false);
  });

  it("registers only the read tools in read-only mode", () => {
    const mock = createMockServer();
    registerHotspotTools(mock.server, createMockClient(), true);
    expect(mock.handlers.has("unifi_list_hotspot_guests")).toBe(true);
    expect(mock.handlers.has("unifi_get_hotspot_guest")).toBe(true);
    for (const name of [
      "unifi_end_hotspot_guest_access",
      "unifi_bulk_end_hotspot_guest_access",
      "unifi_issue_personal_wifi_password",
      "unifi_revoke_personal_wifi_password",
    ]) {
      expect(mock.handlers.has(name)).toBe(false);
    }
  });

  it.each([
    ["unifi_list_hotspot_guests", { readOnlyHint: true, destructiveHint: false }],
    ["unifi_get_hotspot_guest", { readOnlyHint: true, destructiveHint: false }],
    ["unifi_end_hotspot_guest_access", { readOnlyHint: false, destructiveHint: false, idempotentHint: true }],
    ["unifi_bulk_end_hotspot_guest_access", { readOnlyHint: false, destructiveHint: true }],
    ["unifi_issue_personal_wifi_password", { readOnlyHint: false, destructiveHint: false, idempotentHint: false }],
    ["unifi_revoke_personal_wifi_password", { readOnlyHint: false, destructiveHint: false, idempotentHint: true }],
  ])("%s has the right annotations", (name, expected) => {
    expect(configs.get(name).annotations).toMatchObject(expected);
  });

  describe("unifi_list_hotspot_guests", () => {
    it("lists guests with paging and filter, redacting passwords by default", async () => {
      mockFn(client, "get").mockResolvedValue({ offset: 0, limit: 25, count: 1, totalCount: 1, data: [guest] });
      const result = await handlers.get("unifi_list_hotspot_guests")({
        siteId: SITE, offset: 0, limit: 50, filter: "guestDetails.roomNumber.eq('101')",
      });
      expect(mockFn(client, "get")).toHaveBeenCalledWith(
        "/sites/site1/hotspot/guests?offset=0&limit=50&filter=guestDetails.roomNumber.eq%28%27101%27%29"
      );
      expect(result.isError).toBeUndefined();
      expect(result.content[0].text).not.toContain("test-guest-password-fixture");
      expect((result.structuredContent).data[0].personalWifiPassword.password).toBe("[REDACTED]");
      expect((result.structuredContent).data[0].guestDetails.email).toBe("jane.doe@example.com");
    });

    it("returns passwords with includeSecrets: true", async () => {
      mockFn(client, "get").mockResolvedValue({ data: [guest] });
      const result = await handlers.get("unifi_list_hotspot_guests")({ siteId: SITE, includeSecrets: true });
      expect(result.content[0].text).toContain("test-guest-password-fixture");
    });

    it("caps limit at 200, as the API does", () => {
      const schema = parseInputSchema(configs, "unifi_list_hotspot_guests");
      expect(schema.safeParse({ siteId: SITE, limit: 200 }).success).toBe(true);
      expect(schema.safeParse({ siteId: SITE, limit: 201 }).success).toBe(false);
    });

    it("returns the error when the request fails", async () => {
      mockFn(client, "get").mockRejectedValue(new Error("API Error: 404"));
      const result = await handlers.get("unifi_list_hotspot_guests")({ siteId: SITE });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("404");
    });
  });

  describe("unifi_get_hotspot_guest", () => {
    it("gets a guest, redacting the password by default", async () => {
      mockFn(client, "get").mockResolvedValue(guest);
      const result = await handlers.get("unifi_get_hotspot_guest")({ siteId: SITE, guestId: GUEST });
      expect(mockFn(client, "get")).toHaveBeenCalledWith(`/sites/site1/hotspot/guests/${GUEST}`);
      expect(result.content[0].text).not.toContain("test-guest-password-fixture");
      expect((result.structuredContent).personalWifiPassword.ssid).toBe("Hotel Guests");
    });

    it("returns the password with includeSecrets: true", async () => {
      mockFn(client, "get").mockResolvedValue(guest);
      const result = await handlers.get("unifi_get_hotspot_guest")({ siteId: SITE, guestId: GUEST, includeSecrets: true });
      expect((result.structuredContent).personalWifiPassword.password).toBe("test-guest-password-fixture");
    });

    it("returns the error when the request fails", async () => {
      mockFn(client, "get").mockRejectedValue(new Error("API Error: 404"));
      const result = await handlers.get("unifi_get_hotspot_guest")({ siteId: SITE, guestId: GUEST });
      expect(result.isError).toBe(true);
    });
  });

  describe("unifi_end_hotspot_guest_access", () => {
    it("ends the guest's access", async () => {
      mockFn(client, "delete").mockResolvedValue({ unauthorizedGuestDeviceCount: 1 });
      const result = await handlers.get("unifi_end_hotspot_guest_access")({ siteId: SITE, guestId: GUEST });
      expect(mockFn(client, "delete")).toHaveBeenCalledWith(`/sites/site1/hotspot/guests/${GUEST}`);
      expect(result.content[0].text).toContain("unauthorizedGuestDeviceCount");
    });

    it("previews with dryRun and sends nothing", async () => {
      const result = await handlers.get("unifi_end_hotspot_guest_access")({ siteId: SITE, guestId: GUEST, dryRun: true });
      expect(mockFn(client, "delete")).not.toHaveBeenCalled();
      expect(result.structuredContent).toMatchObject({
        dryRun: true, wouldExecute: { method: "DELETE", path: `/sites/site1/hotspot/guests/${GUEST}` },
      });
    });

    it("returns the error when the request fails", async () => {
      mockFn(client, "delete").mockRejectedValue(new Error("API Error: 404"));
      const result = await handlers.get("unifi_end_hotspot_guest_access")({ siteId: SITE, guestId: GUEST });
      expect(result.isError).toBe(true);
    });
  });

  describe("unifi_bulk_end_hotspot_guest_access", () => {
    const filter = "guestDetails.roomNumber.eq('101')";
    const path = "/sites/site1/hotspot/guests?filter=guestDetails.roomNumber.eq%28%27101%27%29";

    it("is described as DESTRUCTIVE", () => {
      expect(configs.get("unifi_bulk_end_hotspot_guest_access").description.startsWith("DESTRUCTIVE:")).toBe(true);
    });

    it.each([undefined, false])("refuses without confirm (%s)", async (confirm) => {
      const result = await handlers.get("unifi_bulk_end_hotspot_guest_access")({ siteId: SITE, filter, confirm });
      expect(mockFn(client, "delete")).not.toHaveBeenCalled();
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("confirm: true");
    });

    it("ends the matching guests' access with confirm: true", async () => {
      mockFn(client, "delete").mockResolvedValue({ unauthorizedGuestDeviceCount: 3 });
      const result = await handlers.get("unifi_bulk_end_hotspot_guest_access")({ siteId: SITE, filter, confirm: true });
      expect(mockFn(client, "delete")).toHaveBeenCalledWith(path);
      expect(result.content[0].text).toContain("3");
    });

    it("previews without confirm, since a dry run ends nothing", async () => {
      const result = await handlers.get("unifi_bulk_end_hotspot_guest_access")({ siteId: SITE, filter, dryRun: true });
      expect(mockFn(client, "delete")).not.toHaveBeenCalled();
      expect(result.isError).toBeUndefined();
      expect(result.structuredContent).toMatchObject({ dryRun: true, wouldExecute: { method: "DELETE", path } });
    });

    it.each(["", "   "])("rejects a blank filter %j", (blank) => {
      const schema = parseInputSchema(configs, "unifi_bulk_end_hotspot_guest_access");
      expect(schema.safeParse({ siteId: SITE, filter: blank }).success).toBe(false);
    });

    it("returns the error when the request fails", async () => {
      mockFn(client, "delete").mockRejectedValue(new Error("Delete failed"));
      const result = await handlers.get("unifi_bulk_end_hotspot_guest_access")({ siteId: SITE, filter, confirm: true });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("Delete failed");
    });
  });

  describe("unifi_issue_personal_wifi_password", () => {
    const path = `/sites/site1/hotspot/guests/${GUEST}/personal-wifi-password`;
    const issued = { ssid: "Hotel Guests", chosenByGuest: false, password: "test-issued-password-fixture" };

    it("issues a password with no body, redacting it by default", async () => {
      mockFn(client, "post").mockResolvedValue(issued);
      const result = await handlers.get("unifi_issue_personal_wifi_password")({ siteId: SITE, guestId: GUEST });
      expect(mockFn(client, "post")).toHaveBeenCalledWith(path);
      expect(result.content[0].text).not.toContain("test-issued-password-fixture");
      expect(result.structuredContent).toMatchObject({ ssid: "Hotel Guests", password: "[REDACTED]" });
    });

    it("returns the password with includeSecrets: true", async () => {
      mockFn(client, "post").mockResolvedValue(issued);
      const result = await handlers.get("unifi_issue_personal_wifi_password")({ siteId: SITE, guestId: GUEST, includeSecrets: true });
      expect(result.structuredContent).toMatchObject({ password: "test-issued-password-fixture" });
    });

    it("previews with dryRun and sends nothing", async () => {
      const result = await handlers.get("unifi_issue_personal_wifi_password")({ siteId: SITE, guestId: GUEST, dryRun: true });
      expect(mockFn(client, "post")).not.toHaveBeenCalled();
      expect(result.structuredContent).toMatchObject({ dryRun: true, wouldExecute: { method: "POST", path } });
    });

    it("returns the 409 when no password can be issued", async () => {
      mockFn(client, "post").mockRejectedValue(new Error("API Error: 409 Conflict"));
      const result = await handlers.get("unifi_issue_personal_wifi_password")({ siteId: SITE, guestId: GUEST });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("409");
    });
  });

  describe("unifi_revoke_personal_wifi_password", () => {
    const path = `/sites/site1/hotspot/guests/${GUEST}/personal-wifi-password`;

    it("revokes the password", async () => {
      mockFn(client, "delete").mockResolvedValue("");
      const result = await handlers.get("unifi_revoke_personal_wifi_password")({ siteId: SITE, guestId: GUEST });
      expect(mockFn(client, "delete")).toHaveBeenCalledWith(path);
      expect(result.isError).toBeUndefined();
    });

    it("previews with dryRun and sends nothing", async () => {
      const result = await handlers.get("unifi_revoke_personal_wifi_password")({ siteId: SITE, guestId: GUEST, dryRun: true });
      expect(mockFn(client, "delete")).not.toHaveBeenCalled();
      expect(result.structuredContent).toMatchObject({ dryRun: true, wouldExecute: { method: "DELETE", path } });
    });

    it("returns the error when the request fails", async () => {
      mockFn(client, "delete").mockRejectedValue(new Error("API Error: 404"));
      const result = await handlers.get("unifi_revoke_personal_wifi_password")({ siteId: SITE, guestId: GUEST });
      expect(result.isError).toBe(true);
    });
  });

  describe("output schemas", () => {
    // Published the way registerAllTools() does it.
    const outputOf = (name: string) => looseOutput(configs.get(name).outputSchema as z.ZodRawShape);

    it("accept the documented guest, a sparse one with nulls, and unknown fields", () => {
      expect(outputOf("unifi_get_hotspot_guest").safeParse(guest).success).toBe(true);
      const sparse = {
        id: GUEST,
        macAddress: "ba:42:8b:0d:f4:9c",
        authorization: { authorizationMethod: "PASSWORD", voucherId: null, usage: null },
        guestDetails: { roomNumber: "101", firstName: null, lastName: null, email: null },
        personalWifiPassword: null,
        futureField: 1,
      };
      expect(outputOf("unifi_get_hotspot_guest").safeParse(sparse).success).toBe(true);
      expect(outputOf("unifi_list_hotspot_guests").safeParse({ offset: 0, count: 2, data: [guest, sparse] }).success).toBe(true);
    });

    it("accept a live guest row (11.2.48), which omits absent fields", () => {
      // Captured live from a captive-portal SSID (ids and MAC replaced): no
      // voucherId, usage, guestDetails or personalWifiPassword at all.
      const live = {
        id: "9e07e00a-0000-4000-8000-000000000001",
        macAddress: "d6:00:00:00:00:01",
        authorization: { authorizedAt: "2026-12-12T15:30:05Z", authorizationMethod: "OTHER", expiresAt: "2026-12-19T15:30:05Z" },
      };
      expect(outputOf("unifi_get_hotspot_guest").safeParse(live).success).toBe(true);
      expect(outputOf("unifi_list_hotspot_guests").safeParse({ offset: 0, limit: 200, count: 1, totalCount: 1, data: [live] }).success).toBe(true);
    });

    it("still rejects a wholesale-wrong id", () => {
      expect(outputOf("unifi_get_hotspot_guest").safeParse({ id: 12345 }).success).toBe(false);
    });
  });
});
