import { describe, expect, it } from "vitest";
import idMessages from "../../messages/id.json";
import enMessages from "../../messages/en.json";
import {
  AUDIT_ACTION_GROUP,
  auditActionToTranslationKey,
  buildGroupToActions,
  resolveAuditActionGroup,
} from "./admin-audit-format";

const EXPECTED_AUDIT_ACTIONS = [
  "verify.approve",
  "verify.reject",
  "property.disable",
  "property.enable",
  "property.delete",
  "property.update",
  "owner.suspend",
  "owner.reactivate",
  "user.ban",
  "user.unban",
  "user.suspend",
  "user.update",
  "refund.request",
  "refund.approve",
  "refund.reject",
  "refund.process",
  "refund.cancel",
  "payout.approve",
  "payout.reject",
  "report.resolve",
  "report.dismiss",
  "review.hide",
  "review.show",
  "notify.send",
  "notify.delete",
  "admin.role",
  "auth.login",
  "auth.logout",
  "room.update",
  "room.delete",
  "booking.transition",
  "booking.extend_lease",
  "booking.termination_request",
  "booking.termination_approved",
  "booking.termination_rejected",
  "booking.check_in",
  "booking.owner_check_in",
  "booking.check_out_request",
  "booking.confirm_checkout",
  "payment.settle",
  "payment.failed",
  "subscription.paid",
  "subscription.payment_failed",
  "invoice.payment.settle",
  "invoice.payment_failed",
  "content.city_visibility",
] as const;

describe("admin-audit-format", () => {
  it("normalizes dot-and-underscore audit actions into camelCase translation keys", () => {
    expect(auditActionToTranslationKey("verify.approve")).toBe("actionVerifyApprove");
    expect(auditActionToTranslationKey("booking.check_in")).toBe("actionBookingCheckIn");
    expect(auditActionToTranslationKey("booking.termination_approved")).toBe(
      "actionBookingTerminationApproved",
    );
    expect(auditActionToTranslationKey("invoice.payment.settle")).toBe("actionInvoicePaymentSettle");
  });

  it("assigns every domain audit action to an operational group", () => {
    expect(resolveAuditActionGroup("booking.termination_approved")).toBe("platform");
    expect(resolveAuditActionGroup("payment.settle")).toBe("finance");
    expect(resolveAuditActionGroup("auth.logout")).toBe("account");
    expect(resolveAuditActionGroup("content.city_visibility")).toBe("platform");
    expect(resolveAuditActionGroup("toString")).toBe("platform");
    expect(Object.keys(AUDIT_ACTION_GROUP).sort()).toEqual([...EXPECTED_AUDIT_ACTIONS].sort());

    const grouped = buildGroupToActions();
    expect(grouped.platform).toContain("booking.termination_approved");
    expect(grouped.finance).toContain("payment.settle");
  });

  it("ensures every known audit action has both Indonesian and English translations", () => {
    const idAudit = idMessages.admin.audit as Record<string, string>;
    const enAudit = enMessages.admin.audit as Record<string, string>;

    for (const action of EXPECTED_AUDIT_ACTIONS) {
      const key = auditActionToTranslationKey(action);
      expect(idAudit[key], `Missing id translation for ${action} -> ${key}`).toBeTruthy();
      expect(enAudit[key], `Missing en translation for ${action} -> ${key}`).toBeTruthy();
    }
  });
});
