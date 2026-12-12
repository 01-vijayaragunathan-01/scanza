import type { StaticImageData } from 'next/image';

export type TeamMember = {
  name: string;
  role: string;
  /** A square photo, e.g. `import asha from '../../public/team/asha.webp'`. null = initials. */
  photo: StaticImageData | null;
};

/**
 * The Scanzaa team on the landing page ("The people behind Scanzaa").
 * PLACEHOLDERS until the real team is added (PROGRESS.md → Open Questions): replace each entry with a real
 * name, role and photo (put photos in apps/web/public/team/). Do not ship these placeholders to production.
 */
export const team: TeamMember[] = [
  { name: 'Team member', role: 'Founder', photo: null },
  { name: 'Team member', role: 'Co-founder', photo: null },
  { name: 'Team member', role: 'Engineering', photo: null },
  { name: 'Team member', role: 'Design', photo: null },
  { name: 'Team member', role: 'Sales', photo: null },
  { name: 'Team member', role: 'Customer success', photo: null },
];
