import {
  actingRestaurantRole,
  can,
  canAny,
  canTransitionOrder,
  isOwnScoped,
  Permission,
  PERMISSIONS,
} from '@scanzaa/shared';
import { describe, expect, it } from 'vitest';

describe('permission matrix (SCANZAA.md Part 5)', () => {
  it('gives every permission at least one role', () => {
    for (const p of Object.values(Permission)) expect(PERMISSIONS[p].length).toBeGreaterThan(0);
  });

  it('matches key cells of the matrix', () => {
    expect(can('SUPER_ADMIN', Permission.PLATFORM_USERS_MANAGE)).toBe(true);
    expect(can('ADMIN', Permission.PLATFORM_USERS_MANAGE)).toBe(false);
    expect(can('SALES_EXECUTIVE', Permission.ORDER_TAKE)).toBe(false);
    expect(can('SALES_EXECUTIVE', Permission.MENU_MANAGE)).toBe(false);
    expect(can('WAITER', Permission.ORDER_TAKE)).toBe(true);
    expect(can('CHEF', Permission.DISH_AVAILABILITY)).toBe(true);
    expect(can('CHEF', Permission.MENU_MANAGE)).toBe(false);
    expect(can('MANAGER', Permission.STAFF_MANAGERS_MANAGE)).toBe(false);
    expect(can('OWNER', Permission.RESTAURANT_THEME_EDIT)).toBe(true);
    expect(can('OWNER', Permission.RESTAURANT_SUSPEND)).toBe(false);
    expect(can(null, Permission.ORDER_VIEW)).toBe(false);
  });

  it('the Super Admin has every permission and acts as an Owner (Prompt 29)', () => {
    for (const p of Object.values(Permission)) expect(can('SUPER_ADMIN', p), p).toBe(true);
    expect(actingRestaurantRole('SUPER_ADMIN', null)).toBe('OWNER');
    expect(actingRestaurantRole('SUPER_ADMIN', 'CHEF')).toBe('CHEF');
    expect(actingRestaurantRole('ADMIN', null)).toBe('OWNER');
    expect(actingRestaurantRole('SALES_EXECUTIVE', null)).toBeNull();
    expect(
      canTransitionOrder(actingRestaurantRole('SUPER_ADMIN', null), 'PLACED', 'ACCEPTED'),
    ).toBe(true);
    expect(canTransitionOrder(actingRestaurantRole('ADMIN', null), 'PLACED', 'ACCEPTED')).toBe(
      true,
    );
  });

  it('inside a restaurant the Admin has everything an Owner has (2026-12-24)', () => {
    for (const p of Object.values(Permission)) {
      if (can('OWNER', p)) expect(can('ADMIN', p), p).toBe(true);
    }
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
