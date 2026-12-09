import test from 'node:test';
import assert from 'node:assert/strict';
import { SUBSCRIPTION_PLANS, YEARLY_PRICE_MINOR, addMonths, formatINR, isSubscriptionPlan, sqlDateTime, subscriptionState } from '../lib/subscription.js';

test('subscription pricing derives monthly and 6-month plans from 75 thousand yearly', () => {
  assert.equal(YEARLY_PRICE_MINOR, 7500000);
  assert.equal(SUBSCRIPTION_PLANS.yearly.amountMinor, 7500000);
  assert.equal(SUBSCRIPTION_PLANS.six_months.amountMinor, 3750000);
  assert.equal(SUBSCRIPTION_PLANS.monthly.amountMinor, 625000);
  assert.equal(SUBSCRIPTION_PLANS.monthly.months, 1);
  assert.equal(SUBSCRIPTION_PLANS.six_months.months, 6);
  assert.equal(SUBSCRIPTION_PLANS.yearly.months, 12);
  assert.ok(isSubscriptionPlan('monthly'));
  assert.ok(isSubscriptionPlan('six_months'));
  assert.ok(isSubscriptionPlan('yearly'));
  assert.ok(!isSubscriptionPlan('weekly'));
  assert.equal(formatINR(625000), '₹6,250');
  assert.equal(formatINR(3750000), '₹37,500');
  assert.equal(formatINR(7500000), '₹75,000');
});

test('subscription period adds plan months with month-end clamping', () => {
  assert.equal(sqlDateTime(addMonths('2026-01-31', 1)), '2026-02-28 00:00:00');
  assert.equal(sqlDateTime(addMonths('2026-01-15', 6)), '2026-07-15 00:00:00');
  assert.equal(sqlDateTime(addMonths('2026-01-15', 12)), '2027-01-15 00:00:00');
});

test('subscription state blocks expired, suspended, cancelled and missing plans', () => {
  const now = new Date('2026-12-09T00:00:00Z');
  assert.equal(subscriptionState({}, now).status, 'none');
  assert.equal(subscriptionState({}, now).blocked, true);
  assert.equal(subscriptionState({ plan: 'yearly', status: 'active', endsAt: '2027-06-01' }, now).status, 'active');
  assert.equal(subscriptionState({ plan: 'monthly', status: 'active', endsAt: '2026-12-20' }, now).status, 'expiring');
  assert.equal(subscriptionState({ plan: 'monthly', status: 'active', endsAt: '2026-12-08', graceDays: 0 }, now).status, 'expired');
  assert.equal(subscriptionState({ plan: 'monthly', status: 'active', endsAt: '2026-12-08', graceDays: 0 }, now).blocked, true);
  // Default 7-day grace: 1 day past end is 'grace' (not blocked); day 8 is 'expired'.
  assert.equal(subscriptionState({ plan: 'monthly', status: 'active', endsAt: '2026-12-08' }, now).status, 'grace');
  assert.equal(subscriptionState({ plan: 'monthly', status: 'active', endsAt: '2026-12-08' }, now).blocked, false);
  assert.equal(subscriptionState({ plan: 'monthly', status: 'active', endsAt: '2026-12-01' }, now).status, 'expired');
  assert.equal(subscriptionState({ plan: 'yearly', status: 'suspended', endsAt: '2027-06-01' }, now).status, 'suspended');
  assert.equal(subscriptionState({ plan: 'yearly', status: 'cancelled', endsAt: '2027-06-01' }, now).blocked, true);
  assert.equal(subscriptionState({ subscription_plan: 'six_months', subscription_status: 'active', subscription_ends_at: '2027-06-01' }, now).status, 'active');
});
