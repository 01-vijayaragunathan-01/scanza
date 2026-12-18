/** Query keys of the billing screens (Prompt 24). Lists and single bills are separate, so refreshing one list
 *  doesn't refetch the open bill (reading an open bill brings it up to date with its orders). */
export const billsKey = (restaurantId: string) => ['r', restaurantId, 'bill-lists'] as const;
export const billKey = (restaurantId: string, billId: string) =>
  ['r', restaurantId, 'bill', billId] as const;
