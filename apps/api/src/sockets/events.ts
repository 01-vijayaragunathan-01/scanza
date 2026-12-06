/**
 * Realtime event hooks (RENZA.md "Realtime rooms"). Services call these; until Prompt 11 wires
 * Socket.io they do nothing, so callers never need to change.
 */

export type PlatformActivityEvent = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  restaurantId: string | null;
  actorId: string;
  createdAt: string;
};

/** activity:new → room platform:admins. Stub until Prompt 11. */
export function emitPlatformActivity(_event: PlatformActivityEvent): void {
  // intentionally empty
}

export type DishAvailabilityEvent = { restaurantId: string; dishId: string; isAvailable: boolean };

/** dish:availability → restaurant rooms + tenant site. Stub until Prompt 11. */
export function emitDishAvailability(_event: DishAvailabilityEvent): void {
  // intentionally empty
}
