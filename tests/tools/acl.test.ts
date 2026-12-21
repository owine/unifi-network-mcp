import { describe, it, expect, beforeEach } from "vitest";
import { createMockServer, createMockClient, mockFn, parseInputSchema } from "./_helpers.js";
import { registerAclTools } from "../../src/tools/acl.js";

const WRITE_METHODS = ["post", "put", "patch", "delete"] as const;

/** Asserts `method` ran once (no retry) and no other write method ran at all. */
function expectOnlyWrite(client: ReturnType<typeof createMockClient>, method: (typeof WRITE_METHODS)[number]) {
  for (const other of WRITE_METHODS) {
    expect(mockFn(client, other)).toHaveBeenCalledTimes(other === method ? 1 : 0);
  }
}

describe("registerAclTools", () => {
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

  describe("read-only tools", () => {
    beforeEach(() => {
      registerAclTools(server, client, false);
    });

    describe("unifi_list_acl_rules", () => {
      it("should register the tool", () => {
        expect(handlers.has("unifi_list_acl_rules")).toBe(true);
      });

      it("should have correct annotations", () => {
        const config = configs.get("unifi_list_acl_rules");
        expect(config?.annotations.readOnlyHint).toBe(true);
        expect(config?.annotations.destructiveHint).toBe(false);
      });

      it("should return success when client.get succeeds", async () => {
        const mockData = {
          data: [{ id: "rule1", name: "Allow SSH", enabled: true }],
        };
        mockFn(client, "get").mockResolvedValue(mockData);

        const handler = handlers.get("unifi_list_acl_rules");
        const result = await handler({
          siteId: "site123",
          offset: 0,
          limit: 25,
        });

        expect(mockFn(client, "get")).toHaveBeenCalledWith(
          "/sites/site123/acl-rules?offset=0&limit=25"
        );
        expect(result.content).toBeDefined();
        expect(result.content[0].text).toContain("Allow SSH");
        expect(result.isError).toBeUndefined();
      });

      it("should return error when client.get fails", async () => {
        const testError = new Error("API connection failed");
        mockFn(client, "get").mockRejectedValue(testError);

        const handler = handlers.get("unifi_list_acl_rules");
        const result = await handler({ siteId: "site123" });

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain("API connection failed");
      });
    });

    describe("unifi_get_acl_rule", () => {
      it("should register the tool", () => {
        expect(handlers.has("unifi_get_acl_rule")).toBe(true);
      });

      it("should have correct annotations", () => {
        const config = configs.get("unifi_get_acl_rule");
        expect(config?.annotations.readOnlyHint).toBe(true);
        expect(config?.annotations.destructiveHint).toBe(false);
      });

      it("should return success when client.get succeeds", async () => {
        const mockData = { id: "rule1", name: "Allow SSH", enabled: true };
        mockFn(client, "get").mockResolvedValue(mockData);

        const handler = handlers.get("unifi_get_acl_rule");
        const result = await handler({
          siteId: "site123",
          aclRuleId: "rule1",
        });

        expect(mockFn(client, "get")).toHaveBeenCalledWith(
          "/sites/site123/acl-rules/rule1"
        );
        expect(result.content).toBeDefined();
        expect(result.content[0].text).toContain("Allow SSH");
        expect(result.isError).toBeUndefined();
      });

      it("should return error when client.get fails", async () => {
        const testError = new Error("Rule not found");
        mockFn(client, "get").mockRejectedValue(testError);

        const handler = handlers.get("unifi_get_acl_rule");
        const result = await handler({
          siteId: "site123",
          aclRuleId: "rule1",
        });

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain("Rule not found");
      });
    });

    describe("unifi_get_acl_rule_ordering", () => {
      it("should register the tool", () => {
        expect(handlers.has("unifi_get_acl_rule_ordering")).toBe(true);
      });

      it("should have correct annotations", () => {
        const config = configs.get("unifi_get_acl_rule_ordering");
        expect(config?.annotations.readOnlyHint).toBe(true);
        expect(config?.annotations.destructiveHint).toBe(false);
      });

      it("should return success when client.get succeeds", async () => {
        const mockData = {
          beforeSystemDefined: ["rule1"],
          afterSystemDefined: ["rule2"],
        };
        mockFn(client, "get").mockResolvedValue(mockData);

        const handler = handlers.get("unifi_get_acl_rule_ordering");
        const result = await handler({ siteId: "site123" });

        expect(mockFn(client, "get")).toHaveBeenCalledWith(
          "/sites/site123/acl-rules/ordering"
        );
        expect(result.content).toBeDefined();
        expect(result.isError).toBeUndefined();
      });

      it("should return error when client.get fails", async () => {
        const testError = new Error("Failed to fetch ordering");
        mockFn(client, "get").mockRejectedValue(testError);

        const handler = handlers.get("unifi_get_acl_rule_ordering");
        const result = await handler({ siteId: "site123" });

        expect(result.isError).toBe(true);
      });
    });
  });

  describe("write tools", () => {
    beforeEach(() => {
      registerAclTools(server, client, false);
    });

    describe("unifi_create_acl_rule", () => {
      it("should register the tool", () => {
        expect(handlers.has("unifi_create_acl_rule")).toBe(true);
      });

      it("should have correct annotations", () => {
        const config = configs.get("unifi_create_acl_rule");
        expect(config?.annotations.readOnlyHint).toBe(false);
        expect(config?.annotations.destructiveHint).toBe(false);
        expect(config?.annotations.idempotentHint).toBe(false);
      });

      it("should return success when client.post succeeds", async () => {
        const mockData = { id: "rule2", name: "Allow HTTP", enabled: true };
        mockFn(client, "post").mockResolvedValue(mockData);

        const handler = handlers.get("unifi_create_acl_rule");
        const result = await handler({
          siteId: "site123",
          type: "IPV4",
          name: "Allow HTTP",
          enabled: true,
          action: "ALLOW",
          confirm: true,
          description: "Allow HTTP traffic",
          protocolFilter: ["TCP"],
        });

        expect(mockFn(client, "post")).toHaveBeenCalledWith(
          "/sites/site123/acl-rules",
          {
            type: "IPV4",
            name: "Allow HTTP",
            enabled: true,
            action: "ALLOW",
            description: "Allow HTTP traffic",
            protocolFilter: ["TCP"],
          }
        );
        expect(result.content).toBeDefined();
        expect(result.isError).toBeUndefined();
      });

      it("should handle optional fields correctly", async () => {
        const mockData = { id: "rule2", name: "Allow HTTP", enabled: true };
        mockFn(client, "post").mockResolvedValue(mockData);

        const handler = handlers.get("unifi_create_acl_rule");
        await handler({
          siteId: "site123",
          type: "IPV4",
          name: "Allow HTTP",
          enabled: true,
          action: "ALLOW",
          confirm: true,
        });

        const callArgs = mockFn(client, "post").mock.calls[0];
        expect(callArgs[1]).not.toHaveProperty("description");
        expect(callArgs[1]).not.toHaveProperty("protocolFilter");
        expect(callArgs[1]).not.toHaveProperty("sourceFilter");
        expect(callArgs[1]).not.toHaveProperty("destinationFilter");
        expect(callArgs[1]).not.toHaveProperty("enforcingDeviceFilter");
      });

      it("should pass through source/destination/enforcingDevice filters when provided", async () => {
        mockFn(client, "post").mockResolvedValue({ id: "rule3" });

        const handler = handlers.get("unifi_create_acl_rule");
        await handler({
          siteId: "site123",
          type: "IPV4",
          name: "Filtered rule",
          enabled: true,
          action: "BLOCK",
          sourceFilter: { type: "NETWORK", value: "n1" },
          destinationFilter: { type: "IP", value: "10.0.0.1" },
          enforcingDeviceFilter: { type: "ALL" },
        });

        const callArgs = mockFn(client, "post").mock.calls[0];
        expect(callArgs[1]).toMatchObject({
          sourceFilter: { type: "NETWORK", value: "n1" },
          destinationFilter: { type: "IP", value: "10.0.0.1" },
          enforcingDeviceFilter: { type: "ALL" },
        });
      });

      it("should return error and write nothing further when client.post fails", async () => {
        const testError = new Error("Failed to create rule");
        mockFn(client, "post").mockRejectedValue(testError);

        const handler = handlers.get("unifi_create_acl_rule");
        const result = await handler({
          siteId: "site123",
          type: "IPV4",
          name: "Block HTTP",
          enabled: true,
          action: "BLOCK",
        });

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain("Failed to create rule");
        expectOnlyWrite(client, "post");
      });

      it("should return dry run preview when dryRun=true", async () => {
        const handler = handlers.get("unifi_create_acl_rule");
        const result = await handler({
          siteId: "site123",
          type: "IPV4",
          name: "Allow HTTP",
          enabled: true,
          action: "ALLOW",
          dryRun: true,
        });

        expect(mockFn(client, "post")).not.toHaveBeenCalled();
        expect(result.content).toBeDefined();
        const text = result.content[0].text;
        expect(text).toContain('"dryRun":true');
        expect(text).toContain("POST");
        expect(text).toContain("/sites/site123/acl-rules");
      });

      it("should reject invalid type via schema", () => {
        const schema = parseInputSchema(configs, "unifi_create_acl_rule");
        const result = schema.safeParse({
          siteId: "site1",
          type: "IPV6",
          name: "rule",
          enabled: true,
          action: "ALLOW",
        });
        expect(result.success).toBe(false);
      });

      it("should reject invalid action via schema", () => {
        const schema = parseInputSchema(configs, "unifi_create_acl_rule");
        const result = schema.safeParse({
          siteId: "site1",
          type: "IPV4",
          name: "rule",
          enabled: true,
          action: "DENY",
        });
        expect(result.success).toBe(false);
      });

      it("should reject invalid protocolFilter values via schema", () => {
        const schema = parseInputSchema(configs, "unifi_create_acl_rule");
        const result = schema.safeParse({
          siteId: "site1",
          type: "IPV4",
          name: "rule",
          enabled: true,
          action: "ALLOW",
          protocolFilter: ["ICMP"],
        });
        expect(result.success).toBe(false);
      });

      it("should accept valid TCP/UDP protocolFilter via schema", () => {
        const schema = parseInputSchema(configs, "unifi_create_acl_rule");
        const result = schema.safeParse({
          siteId: "site1",
          type: "IPV4",
          name: "rule",
          enabled: true,
          action: "BLOCK",
          protocolFilter: ["TCP", "UDP"],
        });
        expect(result.success).toBe(true);
      });
    });

    describe("unifi_update_acl_rule", () => {
      it("should register the tool", () => {
        expect(handlers.has("unifi_update_acl_rule")).toBe(true);
      });

      it("should have correct annotations", () => {
        const config = configs.get("unifi_update_acl_rule");
        expect(config?.annotations.readOnlyHint).toBe(false);
        expect(config?.annotations.destructiveHint).toBe(false);
        expect(config?.annotations.idempotentHint).toBe(true);
      });

      const currentRule = {
        id: "rule1",
        index: 3,
        metadata: { origin: "USER_DEFINED" },
        type: "IPV4",
        name: "Block cameras",
        enabled: true,
        action: "BLOCK",
        description: "Cameras may not reach the LAN",
        protocolFilter: ["TCP"],
        sourceFilter: { type: "IP_ADDRESSES_OR_SUBNETS", ipAddressesOrSubnets: ["10.0.50.0/24"] },
        destinationFilter: { type: "IP_ADDRESSES_OR_SUBNETS", ipAddressesOrSubnets: ["10.0.1.0/24"] },
        enforcingDeviceFilter: { type: "DEVICES", deviceIds: ["sw1"] },
      };
      // What the PUT body should carry: everything but the read-only id/index/metadata.
      const currentBody = Object.fromEntries(
        Object.entries(currentRule).filter(([key]) => !["id", "index", "metadata"].includes(key))
      );

      it("keeps every current field when only the name changes", async () => {
        mockFn(client, "get").mockResolvedValue(currentRule);
        mockFn(client, "put").mockResolvedValue({ ...currentRule, name: "Renamed" });

        const handler = handlers.get("unifi_update_acl_rule");
        const result = await handler({ siteId: "site123", aclRuleId: "rule1", name: "Renamed" });

        expect(mockFn(client, "get")).toHaveBeenCalledWith("/sites/site123/acl-rules/rule1");
        expect(mockFn(client, "put")).toHaveBeenCalledWith(
          "/sites/site123/acl-rules/rule1",
          { ...currentBody, name: "Renamed" }
        );
        expect(result.isError).toBeUndefined();
      });

      it("sends null to clear an optional filter", async () => {
        mockFn(client, "get").mockResolvedValue(currentRule);
        mockFn(client, "put").mockResolvedValue(currentRule);

        const handler = handlers.get("unifi_update_acl_rule");
        // null means all protocols: a change to what the rule matches.
        await handler({ siteId: "site123", aclRuleId: "rule1", protocolFilter: null, confirm: true });

        expect(mockFn(client, "put").mock.calls[0][1]).toEqual({ ...currentBody, protocolFilter: null });
      });

      it("drops the old type's filters when the type changes", async () => {
        mockFn(client, "get").mockResolvedValue(currentRule);
        mockFn(client, "put").mockResolvedValue(currentRule);
        const macSource = { type: "MAC_ADDRESSES", macAddresses: ["aa:bb:cc:dd:ee:ff"] };

        await handlers.get("unifi_update_acl_rule")({
          siteId: "site123", aclRuleId: "rule1", type: "MAC", sourceFilter: macSource, confirm: true,
        });

        // The IPV4 destination and protocol filters do not carry over into a MAC rule.
        const typeAgnostic = Object.fromEntries(Object.entries(currentBody)
          .filter(([key]) => !["protocolFilter", "sourceFilter", "destinationFilter"].includes(key)));
        expect(mockFn(client, "put").mock.calls[0][1]).toEqual({ ...typeAgnostic, type: "MAC", sourceFilter: macSource });
      });

      it("keeps the filters when the type is restated unchanged", async () => {
        mockFn(client, "get").mockResolvedValue(currentRule);
        mockFn(client, "put").mockResolvedValue(currentRule);

        await handlers.get("unifi_update_acl_rule")({ siteId: "site123", aclRuleId: "rule1", type: "IPV4", name: "Renamed" });

        expect(mockFn(client, "put").mock.calls[0][1]).toEqual({ ...currentBody, name: "Renamed" });
      });

      it("accepts a partial update and a null filter via schema", () => {
        const schema = parseInputSchema(configs, "unifi_update_acl_rule");
        expect(schema.safeParse({ siteId: "site1", aclRuleId: "rule1", name: "x", protocolFilter: null }).success).toBe(true);
      });

      it("should refuse to PUT when the current rule lacks required fields", async () => {
        const incomplete = Object.fromEntries(
          Object.entries(currentRule).filter(([field]) => !["enabled", "action"].includes(field))
        );
        mockFn(client, "get").mockResolvedValue(incomplete);

        const result = await handlers.get("unifi_update_acl_rule")({ siteId: "site123", aclRuleId: "rule1", name: "Renamed" });

        expect(mockFn(client, "get")).toHaveBeenCalledWith("/sites/site123/acl-rules/rule1");
        expect(mockFn(client, "put")).not.toHaveBeenCalled();
        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain("Missing required fields: enabled, action");
      });

      it("should return error when client.put fails", async () => {
        mockFn(client, "get").mockResolvedValue(currentRule);
        mockFn(client, "put").mockRejectedValue(new Error("Rule not found"));

        const handler = handlers.get("unifi_update_acl_rule");
        const result = await handler({ siteId: "site123", aclRuleId: "rule1", name: "Updated" });

        expect(result.isError).toBe(true);
      });

      it("previews the merged body when dryRun=true", async () => {
        mockFn(client, "get").mockResolvedValue(currentRule);

        const handler = handlers.get("unifi_update_acl_rule");
        const result = await handler({ siteId: "site123", aclRuleId: "rule1", enabled: false, dryRun: true });

        expect(mockFn(client, "put")).not.toHaveBeenCalled();
        expect(result.structuredContent).toEqual({
          dryRun: true,
          wouldExecute: { method: "PUT", path: "/sites/site123/acl-rules/rule1", body: { ...currentBody, enabled: false } },
          confirmationRequired: "This disables an ACL rule that blocks traffic",
        });
      });

      it("should reject invalid type via schema", () => {
        const schema = parseInputSchema(configs, "unifi_update_acl_rule");
        const result = schema.safeParse({
          siteId: "site1",
          aclRuleId: "rule1",
          type: "IPV6",
          name: "rule",
          enabled: true,
          action: "ALLOW",
        });
        expect(result.success).toBe(false);
      });

      it("should reject invalid action via schema", () => {
        const schema = parseInputSchema(configs, "unifi_update_acl_rule");
        const result = schema.safeParse({
          siteId: "site1",
          aclRuleId: "rule1",
          type: "IPV4",
          name: "rule",
          enabled: true,
          action: "DROP",
        });
        expect(result.success).toBe(false);
      });

      it("should reject non-array protocolFilter via schema", () => {
        const schema = parseInputSchema(configs, "unifi_update_acl_rule");
        const result = schema.safeParse({
          siteId: "site1",
          aclRuleId: "rule1",
          type: "IPV4",
          name: "rule",
          enabled: true,
          action: "ALLOW",
          protocolFilter: { TCP: true },
        });
        expect(result.success).toBe(false);
      });
    });

    describe("unifi_delete_acl_rule", () => {
      it("should register the tool", () => {
        expect(handlers.has("unifi_delete_acl_rule")).toBe(true);
      });

      it("should have correct annotations", () => {
        const config = configs.get("unifi_delete_acl_rule");
        expect(config?.annotations.readOnlyHint).toBe(false);
        expect(config?.annotations.destructiveHint).toBe(true);
        expect(config?.description).toContain("DESTRUCTIVE:");
      });

      it("should return success when client.delete succeeds", async () => {
        const mockData = { success: true };
        mockFn(client, "delete").mockResolvedValue(mockData);

        const handler = handlers.get("unifi_delete_acl_rule");
        const result = await handler({
          siteId: "site123",
          aclRuleId: "rule1",
          confirm: true,
        });

        expect(mockFn(client, "delete")).toHaveBeenCalledWith(
          "/sites/site123/acl-rules/rule1"
        );
        expect(result.content).toBeDefined();
        expect(result.isError).toBeUndefined();
      });

      it("should return error when client.delete fails", async () => {
        const testError = new Error("Rule not found");
        mockFn(client, "delete").mockRejectedValue(testError);

        const handler = handlers.get("unifi_delete_acl_rule");
        const result = await handler({
          siteId: "site123",
          aclRuleId: "rule1",
          confirm: true,
        });

        expect(result.isError).toBe(true);
      });

      it("should return dry run preview when dryRun=true", async () => {
        const handler = handlers.get("unifi_delete_acl_rule");
        const result = await handler({
          siteId: "site123",
          aclRuleId: "rule1",
          confirm: true,
          dryRun: true,
        });

        expect(mockFn(client, "delete")).not.toHaveBeenCalled();
        expect(result.content).toBeDefined();
        const text = result.content[0].text;
        expect(text).toContain('"dryRun":true');
        expect(text).toContain("DELETE");
      });

      it("should return error when confirm is not provided", async () => {
        const handler = handlers.get("unifi_delete_acl_rule");
        const result = await handler({
          siteId: "site123",
          aclRuleId: "rule1",
        });

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain("requires explicit confirmation");
      });

      it("should return error when confirm is false", async () => {
        const handler = handlers.get("unifi_delete_acl_rule");
        const result = await handler({
          siteId: "site123",
          aclRuleId: "rule1",
          confirm: false,
        });

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain("requires explicit confirmation");
      });
    });

    describe("unifi_reorder_acl_rules", () => {
      it("should register the tool", () => {
        expect(handlers.has("unifi_reorder_acl_rules")).toBe(true);
      });

      it("should have correct annotations", () => {
        const config = configs.get("unifi_reorder_acl_rules");
        expect(config?.annotations.readOnlyHint).toBe(false);
        expect(config?.annotations.destructiveHint).toBe(false);
        expect(config?.annotations.idempotentHint).toBe(true);
      });

      it("should return success when client.put succeeds", async () => {
        const mockData = { success: true };
        mockFn(client, "put").mockResolvedValue(mockData);
        // The current order, read to judge the reorder: the same rules, rotated,
        // then the rule list, read because the rotation moves rules past rule3.
        mockFn(client, "get").mockImplementation((path: string) => Promise.resolve(path.endsWith("/ordering")
          ? { orderedAclRuleIds: ["rule3", "rule1", "rule2"] }
          : { totalCount: 3, data: ["rule1", "rule2", "rule3"].map((id) => ({ id, enabled: true, action: "BLOCK" })) }));

        const handler = handlers.get("unifi_reorder_acl_rules");
        const orderedIds = ["rule1", "rule2", "rule3"];
        const result = await handler({
          siteId: "site123",
          orderedAclRuleIds: orderedIds,
        });

        expect(mockFn(client, "put")).toHaveBeenCalledWith(
          "/sites/site123/acl-rules/ordering",
          { orderedAclRuleIds: orderedIds }
        );
        expect(result.content).toBeDefined();
        expect(result.isError).toBeUndefined();
      });

      it("should return error when client.put fails", async () => {
        const testError = new Error("Invalid rule IDs");
        mockFn(client, "put").mockRejectedValue(testError);

        const handler = handlers.get("unifi_reorder_acl_rules");
        const result = await handler({
          siteId: "site123",
          orderedAclRuleIds: ["rule1"],
        });

        expect(result.isError).toBe(true);
      });

      it("should return dry run preview when dryRun=true", async () => {
        mockFn(client, "get").mockResolvedValue({ orderedAclRuleIds: ["rule1", "rule2", "rule3"] });
        const handler = handlers.get("unifi_reorder_acl_rules");
        const orderedIds = ["rule1", "rule2", "rule3"];
        const result = await handler({
          siteId: "site123",
          orderedAclRuleIds: orderedIds,
          dryRun: true,
        });

        expect(mockFn(client, "put")).not.toHaveBeenCalled();
        expect(result.content).toBeDefined();
        const text = result.content[0].text;
        expect(text).toContain('"dryRun":true');
        expect(text).toContain("PUT");
        expect(text).toContain("/sites/site123/acl-rules/ordering");
      });
    });
  });

  describe("readOnly mode", () => {
    beforeEach(() => {
      registerAclTools(server, client, true);
    });

    it("should register read tools when readOnly=true", () => {
      expect(handlers.has("unifi_list_acl_rules")).toBe(true);
      expect(handlers.has("unifi_get_acl_rule")).toBe(true);
      expect(handlers.has("unifi_get_acl_rule_ordering")).toBe(true);
    });

    it("should not register write tools when readOnly=true", () => {
      expect(handlers.has("unifi_create_acl_rule")).toBe(false);
      expect(handlers.has("unifi_update_acl_rule")).toBe(false);
      expect(handlers.has("unifi_delete_acl_rule")).toBe(false);
      expect(handlers.has("unifi_reorder_acl_rules")).toBe(false);
    });
  });
});
