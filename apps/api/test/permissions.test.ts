import { can, canAny, isOwnScoped, Permission, PERMISSIONS } from '@scanzaa/shared';
import { describe, expect, it } from 'vitest';

describe('permission matrix (SCANZAA.md Part 5)', () => {
  it('gives every permission at least one role', () => {
    for (const p of Object.values(Permission)) expect(PERMISSIONS[p].length).toBeGreaterThan(0);
  });

  it('matches key cells of the matrix', () => {
    expect(can('SUPER_ADMIN', Permission.PLATFORM_USERS_MANAGE)).toBe(true);
    expect(can('ADMIN', Permission.PLATFORM_USERS_MANAGE)).toBe(false);
    expect(can('SUPER_ADMIN', Permission.ORDER_TAKE)).toBe(false);
    expect(can('WAITER', Permission.ORDER_TAKE)).toBe(true);
    expect(can('CHEF', Permission.DISH_AVAILABILITY)).toBe(true);
    expect(can('CHEF', Permission.MENU_MANAGE)).toBe(false);
    expect(can('MANAGER', Permission.STAFF_MANAGERS_MANAGE)).toBe(false);
    expect(can('OWNER', Permission.RESTAURANT_THEME_EDIT)).toBe(true);
    expect(can('OWNER', Permission.RESTAURANT_SUSPEND)).toBe(false);
    expect(can(null, Permission.ORDER_VIEW)).toBe(false);
  });

  it('combines platform and restaurant roles', () => {
    expect(canAny([null, 'MANAGER'], Permission.MENU_MANAGE)).toBe(true);
    expect(canAny(['SALES_EXECUTIVE', undefined], Permission.MENU_MANAGE)).toBe(false);
  });

  it('marks "own" cells', () => {
    expect(isOwnScoped('ADMIN', Permission.ACTIVITY_VIEW)).toBe(true);
    expect(isOwnScoped('SUPER_ADMIN', Permission.ACTIVITY_VIEW)).toBe(false);
    expect(isOwnScoped('SALES_EXECUTIVE', Permission.LEADS_MANAGE)).toBe(true);
    expect(isOwnScoped('WAITER', Permission.REPORTS_WAITER)).toBe(true);
  });
});
