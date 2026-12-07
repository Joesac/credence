import { describe, expect, it } from 'vitest';
import { shouldNotify, toApiPrefs, toDbPrefs } from './notification-prefs';

const allOn = {
  pushEnabled: true,
  depositAlerts: true,
  withdrawalAlerts: true,
  loanAlerts: true,
  reminderAlerts: true,
};

describe('notification preference mapping', () => {
  it('maps camelCase patches to snake_case columns and omits undefined fields', () => {
    expect(toDbPrefs({ pushEnabled: false, depositAlerts: true })).toEqual({
      push_enabled: false,
      deposit_alerts: true,
    });
    expect(toDbPrefs({})).toEqual({});
  });

  it('maps DB rows to the camelCase API shape with defaults', () => {
    expect(toApiPrefs({ push_enabled: false })).toMatchObject({
      pushEnabled: false,
      depositAlerts: true,
    });
    expect(toApiPrefs(null)).toEqual(allOn);
  });

  it('suppresses a category when it is disabled', () => {
    expect(shouldNotify('deposit', { ...allOn, pushEnabled: false })).toBe(false);
    expect(shouldNotify('withdrawal', { ...allOn, withdrawalAlerts: false })).toBe(false);
    expect(shouldNotify('reminder', { ...allOn, reminderAlerts: false })).toBe(false);
    expect(shouldNotify('loan', allOn)).toBe(true);
    expect(shouldNotify('repayment', allOn)).toBe(true);
  });
});
