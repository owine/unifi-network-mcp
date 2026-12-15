import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { NetworkClient } from "../client.js";
import { formatSuccess, formatError } from "../utils/responses.js";
import { buildQuery } from "../utils/query.js";
import {
  READ_ONLY,
  WRITE,
  WRITE_NOT_IDEMPOTENT,
  DESTRUCTIVE,
  formatDryRun,
  requireConfirmation,
  confirmDestructive,
  requireConfirmationIf,
} from "../utils/safety.js";
import {
  listVouchersOutputSchema,
  voucherOutputSchema,
  createVouchersOutputSchema,
  hotspotGuestOutputSchema,
  listHotspotGuestsOutputSchema,
  personalWifiPasswordOutputSchema,
  writeResult,
} from "../utils/output-schemas.js";
import { resourceId } from "../utils/params.js";
import { redactSecrets, REDACTED } from "../utils/secrets.js";

const VOUCHER_BATCH_WITHOUT_CONFIRM = 10;

const includeSecrets = z
  .boolean()
  .optional()
  .describe(`Return personal WiFi passwords in plaintext instead of "${REDACTED}" (default: false). Only set this when the user explicitly needs the password, e.g. to hand it to the guest.`);

const GUEST_FILTER_FIELDS =
  "Filterable: id, macAddress (eq/ne/in/notIn), authorization.authorizedAt and authorization.expiresAt (eq/ne/gt/ge/lt/le), authorization.voucherId and guestDetails.roomNumber (also isNull/isNotNull).";

export function registerHotspotTools(
  server: McpServer,
  client: NetworkClient,
  readOnly = false
) {
  server.registerTool(
    "unifi_list_vouchers",
    {
      description: "List hotspot/guest-portal vouchers at a site. Returns: id, code, name, createdAt, activatedAt (when first guest used it), expiresAt, timeLimitMinutes, dataUsageLimitMBytes, rxRateLimitKbps, txRateLimitKbps, authorizedGuestLimit, authorizedGuestCount, expired. Use filter like 'expired.eq(true)' to bulk-find stale vouchers.",
      inputSchema: {
        siteId: resourceId().describe("Site ID"),
        offset: z
          .number()
          .int()
          .nonnegative()
          .optional()
          .default(0)
          .describe("Number of records to skip"),
        limit: z
          .number()
          .int()
          .min(0)
          .max(1000)
          .optional()
          .default(25)
          .describe("Number of records to return"),
        filter: z
          .string()
          .optional()
          .describe("Filter expression (e.g., 'expired.eq(true)')"),
      },
      outputSchema: listVouchersOutputSchema,
      annotations: READ_ONLY,
    },
    async ({ siteId, offset, limit, filter }) => {
      try {
        const query = buildQuery({ offset, limit, filter });
        const data = await client.get(
          `/sites/${siteId}/hotspot/vouchers${query}`
        );
        return formatSuccess(data, { structured: true });
      } catch (err) {
        return formatError(err);
      }
    }
  );

  server.registerTool(
    "unifi_get_voucher",
    {
      description: "Get a specific hotspot voucher by ID (same fields as the list entry).",
      inputSchema: {
        siteId: resourceId().describe("Site ID"),
        voucherId: resourceId().describe("Voucher ID"),
      },
      outputSchema: voucherOutputSchema,
      annotations: READ_ONLY,
    },
    async ({ siteId, voucherId }) => {
      try {
        const data = await client.get(
          `/sites/${siteId}/hotspot/vouchers/${voucherId}`
        );
        return formatSuccess(data, { structured: true });
      } catch (err) {
        return formatError(err);
      }
    }
  );

  server.registerTool(
    "unifi_list_hotspot_guests",
    {
      description: `List the guests whose Hotspot access is active, earliest sign-in first; each entry is one guest authorization. Returns: id, macAddress, authorization (authorizedAt, authorizationMethod, expiresAt, voucherId, dataUsageLimitMBytes, rxRateLimitKbps, txRateLimitKbps, usage), guestDetails (roomNumber, firstName, lastName, email), personalWifiPassword (ssid, chosenByGuest, password). Absent fields are omitted: a captive-portal guest (authorizationMethod OTHER) has no voucherId, usage, guestDetails or personalWifiPassword. The API omits a password the guest chose; any other is returned as "${REDACTED}" unless includeSecrets is true. At most 10,000 matching guests are returned, dropping those whose access ends soonest: narrow with an authorization.expiresAt or authorization.authorizedAt filter. ${GUEST_FILTER_FIELDS}`,
      inputSchema: {
        siteId: resourceId().describe("Site ID"),
        offset: z.number().int().nonnegative().optional().describe("Number of records to skip"),
        limit: z.number().int().min(0).max(200).optional().describe("Number of records to return (API default: 25)"),
        filter: z.string().optional().describe("Filter expression, e.g. guestDetails.roomNumber.eq('101')"),
        includeSecrets,
      },
      outputSchema: listHotspotGuestsOutputSchema,
      annotations: READ_ONLY,
    },
    async ({ siteId, offset, limit, filter, includeSecrets }) => {
      try {
        const query = buildQuery({ offset, limit, filter });
        const data = await client.get(`/sites/${siteId}/hotspot/guests${query}`);
        return formatSuccess(includeSecrets ? data : redactSecrets(data), { structured: true });
      } catch (err) {
        return formatError(err);
      }
    }
  );

  server.registerTool(
    "unifi_get_hotspot_guest",
    {
      description: `Get a guest whose Hotspot access is active (same fields as the list entry; personal WiFi password "${REDACTED}" unless includeSecrets is true).`,
      inputSchema: {
        siteId: resourceId().describe("Site ID"),
        guestId: resourceId().describe("Hotspot guest ID, from unifi_list_hotspot_guests"),
        includeSecrets,
      },
      outputSchema: hotspotGuestOutputSchema,
      annotations: READ_ONLY,
    },
    async ({ siteId, guestId, includeSecrets }) => {
      try {
        const data = await client.get(`/sites/${siteId}/hotspot/guests/${guestId}`);
        return formatSuccess(includeSecrets ? data : redactSecrets(data), { structured: true });
      } catch (err) {
        return formatError(err);
      }
    }
  );

  if (readOnly) return;

  server.registerTool(
    "unifi_create_voucher",
    {
      description: `Create one or more hotspot vouchers (use count for batch creation; more than ${VOUCHER_BATCH_WITHOUT_CONFIRM} at once needs confirm: true). Returns: vouchers[] — the created vouchers with their generated codes. Idempotency: not safe to retry — each call mints fresh codes.`,
      inputSchema: {
        siteId: resourceId().describe("Site ID"),
        name: z
          .string()
          .describe("Voucher note/name (duplicated across all generated vouchers)"),
        timeLimitMinutes: z
          .number()
          .int()
          .min(1)
          .max(1000000)
          .describe("How long the voucher provides access (1-1000000 minutes)"),
        count: z
          .number()
          .int()
          .min(1)
          .max(1000)
          .optional()
          .default(1)
          .describe("Number of vouchers to create (1-1000, default: 1)"),
        authorizedGuestLimit: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("How many guests can use this voucher"),
        dataUsageLimitMBytes: z
          .number()
          .int()
          .min(1)
          .max(1048576)
          .optional()
          .describe("Data usage limit in megabytes (1-1048576)"),
        rxRateLimitKbps: z
          .number()
          .int()
          .min(2)
          .max(100000)
          .optional()
          .describe("Download rate limit in kbps (2-100000)"),
        txRateLimitKbps: z
          .number()
          .int()
          .min(2)
          .max(100000)
          .optional()
          .describe("Upload rate limit in kbps (2-100000)"),
        confirm: z
          .boolean()
          .optional()
          .describe(`Set true to confirm creating more than ${VOUCHER_BATCH_WITHOUT_CONFIRM} vouchers at once; not needed with dryRun: true`),
        dryRun: z
          .boolean()
          .optional()
          .describe("Preview this action without executing it"),
      },
      outputSchema: writeResult(createVouchersOutputSchema),
      annotations: WRITE_NOT_IDEMPOTENT,
    },
    async ({
      siteId,
      name,
      timeLimitMinutes,
      count,
      authorizedGuestLimit,
      dataUsageLimitMBytes,
      rxRateLimitKbps,
      txRateLimitKbps,
      confirm,
      dryRun,
    }) => {
      // Each voucher is a guest credential; a large batch is a lot of access
      // to hand out on one unchecked call.
      const opening = count > VOUCHER_BATCH_WITHOUT_CONFIRM ? `This creates ${count} guest access codes` : undefined;
      const guard = requireConfirmationIf(opening, confirm, dryRun);
      if (guard) return guard;
      try {
        const body: Record<string, unknown> = {
          name,
          timeLimitMinutes,
          count,
        };
        if (authorizedGuestLimit !== undefined)
          body.authorizedGuestLimit = authorizedGuestLimit;
        if (dataUsageLimitMBytes !== undefined)
          body.dataUsageLimitMBytes = dataUsageLimitMBytes;
        if (rxRateLimitKbps !== undefined) body.rxRateLimitKbps = rxRateLimitKbps;
        if (txRateLimitKbps !== undefined) body.txRateLimitKbps = txRateLimitKbps;

        if (dryRun)
          return formatDryRun("POST", `/sites/${siteId}/hotspot/vouchers`, body, opening);
        const data = await client.post(
          `/sites/${siteId}/hotspot/vouchers`,
          body
        );
        return formatSuccess(data, { structured: true });
      } catch (err) {
        return formatError(err);
      }
    }
  );

  server.registerTool(
    "unifi_delete_voucher",
    {
      description: "DESTRUCTIVE: Delete a hotspot voucher. Returns: vouchersDeleted (count of vouchers removed).",
      inputSchema: {
        siteId: resourceId().describe("Site ID"),
        voucherId: resourceId().describe("Voucher ID"),
        confirm: confirmDestructive(),
        dryRun: z
          .boolean()
          .optional()
          .describe("Preview this action without executing it"),
      },
      annotations: DESTRUCTIVE,
    },
    async ({ siteId, voucherId, confirm, dryRun }) => {
      const guard = dryRun ? null : requireConfirmation(confirm, "This will permanently delete the voucher");
      if (guard) return guard;

      try {
        const path = `/sites/${siteId}/hotspot/vouchers/${voucherId}`;
        if (dryRun) return formatDryRun("DELETE", path);
        const data = await client.delete(path);
        return formatSuccess(data);
      } catch (err) {
        return formatError(err);
      }
    }
  );

  server.registerTool(
    "unifi_bulk_delete_vouchers",
    {
      description: "DESTRUCTIVE: Bulk delete hotspot vouchers matching a filter. The dry run shows only the request, not which vouchers match: call unifi_list_vouchers with the same filter first. Returns: vouchersDeleted (count of vouchers removed).",
      inputSchema: {
        siteId: resourceId().describe("Site ID"),
        filter: z
          .string()
          .trim()
          .min(1)
          .describe(
            "Required filter expression, e.g. expired.eq(true) or name.like('guest*')"
          ),
        confirm: confirmDestructive(),
        dryRun: z
          .boolean()
          .optional()
          .describe("Preview this action without executing it"),
      },
      annotations: DESTRUCTIVE,
    },
    async ({ siteId, filter, confirm, dryRun }) => {
      try {
        const guard = dryRun ? null : requireConfirmation(
          confirm,
          "This will delete all vouchers matching the filter"
        );
        if (guard) return guard;

        const query = buildQuery({ filter });
        const path = `/sites/${siteId}/hotspot/vouchers${query}`;
        if (dryRun) return formatDryRun("DELETE", path);
        const data = await client.delete(path);
        return formatSuccess(data);
      } catch (err) {
        return formatError(err);
      }
    }
  );

  server.registerTool(
    "unifi_end_hotspot_guest_access",
    {
      description: "End a Hotspot guest's network access, also when the device is offline: every active authorization of the device ends and it is disconnected. The guest stays in the Hotspot guest history. Returns: unauthorizedGuestDeviceCount.",
      inputSchema: {
        siteId: resourceId().describe("Site ID"),
        guestId: resourceId().describe("Hotspot guest ID, from unifi_list_hotspot_guests"),
        dryRun: z.boolean().optional().describe("Preview this action without executing it"),
      },
      annotations: WRITE,
    },
    async ({ siteId, guestId, dryRun }) => {
      try {
        const path = `/sites/${siteId}/hotspot/guests/${guestId}`;
        if (dryRun) return formatDryRun("DELETE", path);
        const data = await client.delete(path);
        return formatSuccess(data);
      } catch (err) {
        return formatError(err);
      }
    }
  );

  server.registerTool(
    "unifi_bulk_end_hotspot_guest_access",
    {
      description: `DESTRUCTIVE: End network access for every Hotspot guest device matching a filter, e.g. a room or a voucher's guests. Each call ends at most 500 devices: repeat until unauthorizedGuestDeviceCount is 0 (a failed call is safe to repeat). To end a voucher's guests, do it before deleting the voucher, as its guests stop matching authorization.voucherId once it is gone. The dry run shows only the request, not which guests match: call unifi_list_hotspot_guests with the same filter first. ${GUEST_FILTER_FIELDS} Returns: unauthorizedGuestDeviceCount.`,
      inputSchema: {
        siteId: resourceId().describe("Site ID"),
        filter: z
          .string()
          .trim()
          .min(1)
          .describe("Required filter expression, e.g. guestDetails.roomNumber.eq('101') or authorization.voucherId.eq('<voucher ID>')"),
        confirm: confirmDestructive(),
        dryRun: z.boolean().optional().describe("Preview this action without executing it"),
      },
      annotations: DESTRUCTIVE,
    },
    async ({ siteId, filter, confirm, dryRun }) => {
      try {
        const guard = dryRun ? null : requireConfirmation(
          confirm,
          "This will end network access for every Hotspot guest device matching the filter"
        );
        if (guard) return guard;

        const query = buildQuery({ filter });
        const path = `/sites/${siteId}/hotspot/guests${query}`;
        if (dryRun) return formatDryRun("DELETE", path);
        const data = await client.delete(path);
        return formatSuccess(data);
      } catch (err) {
        return formatError(err);
      }
    }
  );

  server.registerTool(
    "unifi_issue_personal_wifi_password",
    {
      description: `Give a Hotspot guest a new generated personal WiFi password, also when they have none yet. Within seconds it replaces their current one on the access points, so the old password stops working. Fails with 409 when no password can be issued: personal WiFi passwords are off, their WiFi cannot be used, or the site is at its limit of active personal WiFi passwords. Returns: ssid, chosenByGuest, password ("${REDACTED}" unless includeSecrets is true; unifi_get_hotspot_guest returns it later). Idempotency: not safe to retry — each call issues a new password.`,
      inputSchema: {
        siteId: resourceId().describe("Site ID"),
        guestId: resourceId().describe("Hotspot guest ID, from unifi_list_hotspot_guests"),
        includeSecrets,
        dryRun: z.boolean().optional().describe("Preview this action without executing it"),
      },
      outputSchema: writeResult(personalWifiPasswordOutputSchema),
      annotations: WRITE_NOT_IDEMPOTENT,
    },
    async ({ siteId, guestId, includeSecrets, dryRun }) => {
      try {
        const path = `/sites/${siteId}/hotspot/guests/${guestId}/personal-wifi-password`;
        if (dryRun) return formatDryRun("POST", path);
        const data = await client.post(path);
        return formatSuccess(includeSecrets ? data : redactSecrets(data), { structured: true });
      } catch (err) {
        return formatError(err);
      }
    }
  );

  server.registerTool(
    "unifi_revoke_personal_wifi_password",
    {
      description: "Remove a Hotspot guest's personal WiFi password; within seconds it stops letting devices join. The guest's Hotspot access stays, and while it lasts they can get a new password from the Hotspot portal: to stop that, use unifi_end_hotspot_guest_access.",
      inputSchema: {
        siteId: resourceId().describe("Site ID"),
        guestId: resourceId().describe("Hotspot guest ID, from unifi_list_hotspot_guests"),
        dryRun: z.boolean().optional().describe("Preview this action without executing it"),
      },
      annotations: WRITE,
    },
    async ({ siteId, guestId, dryRun }) => {
      try {
        const path = `/sites/${siteId}/hotspot/guests/${guestId}/personal-wifi-password`;
        if (dryRun) return formatDryRun("DELETE", path);
        const data = await client.delete(path);
        return formatSuccess(data);
      } catch (err) {
        return formatError(err);
      }
    }
  );
}
