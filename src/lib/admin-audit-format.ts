export type AuditActionGroup =
  | "verification"
  | "platform"
  | "account"
  | "finance"
  | "moderation"
  | "notify";

export const AUDIT_ACTION_GROUP: Record<string, AuditActionGroup> = {
  "verify.approve": "verification",
  "verify.reject": "verification",
  "property.disable": "platform",
  "property.enable": "platform",
  "property.delete": "platform",
  "property.update": "platform",
  "content.city_visibility": "platform",
  "owner.suspend": "account",
  "owner.reactivate": "account",
  "user.ban": "account",
  "user.unban": "account",
  "user.suspend": "account",
  "user.update": "account",
  "refund.request": "finance",
  "refund.approve": "finance",
  "refund.reject": "finance",
  "refund.process": "finance",
  "refund.cancel": "finance",
  "payout.approve": "finance",
  "payout.reject": "finance",
  "payment.settle": "finance",
  "payment.failed": "finance",
  "subscription.paid": "finance",
  "subscription.payment_failed": "finance",
  "invoice.payment.settle": "finance",
  "invoice.payment_failed": "finance",
  "report.resolve": "moderation",
  "report.dismiss": "moderation",
  "review.hide": "moderation",
  "review.show": "moderation",
  "notify.send": "notify",
  "notify.delete": "notify",
  "admin.role": "account",
  "auth.login": "account",
  "auth.logout": "account",
  "room.update": "platform",
  "room.delete": "platform",
  "booking.transition": "platform",
  "booking.extend_lease": "platform",
  "booking.termination_request": "platform",
  "booking.termination_approved": "platform",
  "booking.termination_rejected": "platform",
  "booking.check_in": "platform",
  "booking.owner_check_in": "platform",
  "booking.check_out_request": "platform",
  "booking.confirm_checkout": "platform",
};

/** Converts dot/underscore-separated audit actions (e.g. "booking.check_in") into camelCase translation keys ("actionBookingCheckIn"). */
export function auditActionToTranslationKey(action: string): string {
  const pascal = action
    .split(/[._-]+/)
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join("");
  return `action${pascal}`;
}

/** Resolves an audit event action into its UI filter category group. */
export function resolveAuditActionGroup(action: string): AuditActionGroup {
  if (Object.hasOwn(AUDIT_ACTION_GROUP, action)) {
    return AUDIT_ACTION_GROUP[action];
  }
  const prefix = action.split(".")[0];
  switch (prefix) {
    case "verify":
      return "verification";
    case "payment":
    case "invoice":
    case "subscription":
    case "refund":
    case "payout":
      return "finance";
    case "report":
    case "review":
      return "moderation";
    case "notify":
      return "notify";
    case "owner":
    case "user":
    case "auth":
    case "admin":
      return "account";
    default:
      return "platform";
  }
}

/** Derives server-side group -> action[] filter lists from AUDIT_ACTION_GROUP as a single source of truth. */
export function buildGroupToActions(): Record<AuditActionGroup, string[]> {
  const grouped: Record<AuditActionGroup, string[]> = {
    verification: [],
    platform: [],
    account: [],
    finance: [],
    moderation: [],
    notify: [],
  };
  for (const [action, group] of Object.entries(AUDIT_ACTION_GROUP)) {
    grouped[group].push(action);
  }
  return grouped;
}
