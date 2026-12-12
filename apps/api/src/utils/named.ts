/**
 * Gives a middleware made by a factory a stable function name ("validate", "requirePermission"…), so the route
 * policy test (test/routes.test.ts) can read every route's chain and fail on a route without validation or guards.
 */
export function named<T extends (...args: never[]) => unknown>(name: string, fn: T): T {
  Object.defineProperty(fn, 'name', { value: name });
  return fn;
}
