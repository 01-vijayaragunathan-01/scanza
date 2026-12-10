/**
 * Landing-page pricing. PLACEHOLDER NUMBERS: replace with real prices before launch
 * (PROGRESS.md → Open Questions). This is the only place prices live.
 */
export type Plan = {
  id: 'starter' | 'growth' | 'pro';
  name: string;
  /** Monthly price in rupees (before GST). */
  monthly: number;
  description: string;
  features: string[];
  highlighted?: boolean;
};

export const pricing = {
  currency: '₹',
  period: 'month',
  note: 'Prices exclude GST. Setup of your website and menu is included.',
  plans: [
    {
      id: 'starter',
      name: 'Starter',
      monthly: 999,
      description: 'A website and QR menu for a small café.',
      features: [
        'Your own themed website',
        'QR codes for up to 10 tables',
        'Customer QR ordering',
        '2 staff logins',
      ],
    },
    {
      id: 'growth',
      name: 'Growth',
      monthly: 1999,
      description: 'Waiters, kitchen screen and live orders for a busy restaurant.',
      features: [
        'Everything in Starter',
        'QR codes for up to 30 tables',
        'Waiter app and kitchen display',
        '10 staff logins',
        'Waiter performance reports',
      ],
      highlighted: true,
    },
    {
      id: 'pro',
      name: 'Pro',
      monthly: 3999,
      description: 'For large dining rooms with a full team.',
      features: [
        'Everything in Growth',
        'Unlimited tables',
        'Unlimited staff logins',
        'Priority support',
      ],
    },
  ] satisfies Plan[],
} as const;

export const formatPrice = (n: number) => `${pricing.currency}${n.toLocaleString('en-IN')}`;
