// Company subscription pricing.
// Base price: ₹75,000 per year (75 thousand). Derived plans:
//   Monthly    = yearly / 12 = ₹6,250
//   6 Months   = yearly / 2  = ₹37,500
//   Yearly     = ₹75,000
// Amounts are stored in integer paise (amountMinor).
export const YEARLY_PRICE_MINOR = 7500000;

export const SUBSCRIPTION_PLANS = {
  monthly: { key: 'monthly', label: 'Monthly', months: 1, amountMinor: Math.round(YEARLY_PRICE_MINOR / 12) },
  six_months: { key: 'six_months', label: '6 Months', months: 6, amountMinor: Math.round(YEARLY_PRICE_MINOR / 2) },
  yearly: { key: 'yearly', label: 'Yearly', months: 12, amountMinor: YEARLY_PRICE_MINOR },
};

export const subscriptionPlanList = Object.values(SUBSCRIPTION_PLANS);

export function isSubscriptionPlan(value) {
  return Object.hasOwn(SUBSCRIPTION_PLANS, String(value || ''));
}

export function formatINR(minor) {
  const rupees = Number(minor || 0) / 100;
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(rupees);
}

function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function addMonths(value, months) {
  const base = toDate(value) || new Date();
  const result = new Date(base.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + Number(months || 0));
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

export function sqlDateTime(date) {
  const value = toDate(date) || new Date();
  return value.toISOString().slice(0, 19).replace('T', ' ');
}

export const DEFAULT_GRACE_DAYS = 7;

// subscriptionState({plan,status,startsAt,endsAt,graceDays}, now?)
// -> { status: 'none'|'active'|'expiring'|'grace'|'expired'|'suspended'|'cancelled',
//      daysLeft, graceDaysLeft, graceDays, blocked, plan }
// Grace: after endsAt passes, access stays open during graceDays (default 7, taken from
// the plan snapshot on the company row); only after grace ends is it 'expired'/blocked.
export function subscriptionState(subscription = {}, now = new Date()) {
  const plan = subscription.plan || subscription.subscription_plan || null;
  const status = String(subscription.status || subscription.subscription_status || 'none').toLowerCase();
  const startsAt = subscription.startsAt || subscription.subscription_starts_at || null;
  const endsAt = subscription.endsAt || subscription.subscription_ends_at || null;
  const graceRaw = subscription.graceDays ?? subscription.subscription_grace_days ?? DEFAULT_GRACE_DAYS;
  const graceDays = Math.max(0, Math.min(30, Number(graceRaw) || 0));
  const endDate = toDate(endsAt);
  const daysLeft = endDate ? Math.ceil((endDate.getTime() - now.getTime()) / 86400000) : null;
  const graceEnd = endDate ? endDate.getTime() + graceDays * 86400000 : null;
  const graceDaysLeft = graceEnd ? Math.ceil((graceEnd - now.getTime()) / 86400000) : null;
  if (status === 'suspended' || status === 'cancelled') return { status, daysLeft, graceDaysLeft, graceDays, blocked: true, plan };
  if (!plan || !endDate) return { status: 'none', daysLeft, graceDaysLeft, graceDays, blocked: true, plan: plan || null };
  if (endDate.getTime() <= now.getTime()) {
    if (graceDays > 0 && graceEnd && now.getTime() < graceEnd) return { status: 'grace', daysLeft, graceDaysLeft, graceDays, blocked: false, plan };
    return { status: 'expired', daysLeft, graceDaysLeft, graceDays, blocked: true, plan };
  }
  const startDate = toDate(startsAt);
  if (startDate && startDate.getTime() > now.getTime()) return { status: 'active', daysLeft, graceDaysLeft, graceDays, blocked: false, plan };
  if (daysLeft !== null && daysLeft <= 30) return { status: 'expiring', daysLeft, graceDaysLeft, graceDays, blocked: false, plan };
  return { status: 'active', daysLeft, graceDaysLeft, graceDays, blocked: false, plan };
}
