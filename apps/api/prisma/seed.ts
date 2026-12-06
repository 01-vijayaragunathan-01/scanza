/**
 * Seed (RENZA.md Prompt 3). Safe to re-run: users are upserted, the demo restaurant's menu and
 * tables are only created the first time.
 *
 * Creates:
 *  - SUPER_ADMIN from SEED_SUPERADMIN_EMAIL / SEED_SUPERADMIN_PASSWORD (bcrypt cost 12)
 *  - "Demo Bistro" (slug demo, ACTIVE, ordering BOTH) with the Cyan Fresh theme,
 *    3 categories, 8 dishes, 5 tables (T1–T5, nanoid(12) qrTokens)
 *  - one user per restaurant role: owner/manager/waiter/chef@demo.renza.in (SEED_DEMO_STAFF_PASSWORD)
 */
import { PrismaClient, RestaurantRole, type Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';

const prisma = new PrismaClient();
const BCRYPT_COST = 12;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var ${name} (set it in apps/api/.env)`);
  return value;
}

/** Cyan Fresh preset. Moves to packages/shared/themePresets.ts in Prompt 6. */
const cyanFreshTheme = {
  colors: {
    primary: '#06B6D4',
    secondary: '#0E7490',
    accent: '#F59E0B',
    background: '#FFFFFF',
    surface: '#F8FAFC',
    text: '#0F172A',
    mutedText: '#64748B',
  },
  button: { radius: 'full', style: 'solid', shine: true },
  font: { heading: 'Poppins', body: 'Inter' },
  layout: { menuStyle: 'cards', heroStyle: 'image', showVegFilter: true },
  hero: {
    title: 'Welcome to Demo Bistro',
    subtitle: 'Fresh food, made to order. Scan, order and relax.',
  },
} satisfies Prisma.InputJsonValue;

const menu: {
  name: string;
  dishes: {
    name: string;
    description: string;
    priceInPaise: number;
    isVeg: boolean;
    spiceLevel: number;
    isFeatured?: boolean;
    prepTimeMins: number;
  }[];
}[] = [
  {
    name: 'Starters',
    dishes: [
      {
        name: 'Paneer Tikka',
        description: 'Chargrilled cottage cheese, mint chutney',
        priceInPaise: 24900,
        isVeg: true,
        spiceLevel: 2,
        isFeatured: true,
        prepTimeMins: 15,
      },
      {
        name: 'Chicken 65',
        description: 'Crispy fried chicken, curry leaves',
        priceInPaise: 27900,
        isVeg: false,
        spiceLevel: 3,
        prepTimeMins: 15,
      },
      {
        name: 'Veg Spring Rolls',
        description: 'Crisp rolls, sweet chilli dip',
        priceInPaise: 18900,
        isVeg: true,
        spiceLevel: 1,
        prepTimeMins: 10,
      },
    ],
  },
  {
    name: 'Mains',
    dishes: [
      {
        name: 'Butter Chicken',
        description: 'Tandoori chicken in creamy tomato gravy',
        priceInPaise: 34900,
        isVeg: false,
        spiceLevel: 1,
        isFeatured: true,
        prepTimeMins: 20,
      },
      {
        name: 'Dal Makhani',
        description: 'Slow-cooked black lentils, butter, cream',
        priceInPaise: 22900,
        isVeg: true,
        spiceLevel: 1,
        prepTimeMins: 15,
      },
      {
        name: 'Veg Biryani',
        description: 'Basmati rice, seasonal vegetables, raita',
        priceInPaise: 25900,
        isVeg: true,
        spiceLevel: 2,
        prepTimeMins: 20,
      },
    ],
  },
  {
    name: 'Beverages',
    dishes: [
      {
        name: 'Masala Chai',
        description: 'Spiced Indian tea',
        priceInPaise: 6900,
        isVeg: true,
        spiceLevel: 0,
        prepTimeMins: 5,
      },
      {
        name: 'Cold Coffee',
        description: 'Blended iced coffee, vanilla ice cream',
        priceInPaise: 14900,
        isVeg: true,
        spiceLevel: 0,
        isFeatured: true,
        prepTimeMins: 5,
      },
    ],
  },
];

const demoStaff: { role: RestaurantRole; name: string; email: string }[] = [
  { role: RestaurantRole.OWNER, name: 'Demo Owner', email: 'owner@demo.renza.in' },
  { role: RestaurantRole.MANAGER, name: 'Demo Manager', email: 'manager@demo.renza.in' },
  { role: RestaurantRole.WAITER, name: 'Demo Waiter', email: 'waiter@demo.renza.in' },
  { role: RestaurantRole.CHEF, name: 'Demo Chef', email: 'chef@demo.renza.in' },
];

async function main() {
  const superEmail = requireEnv('SEED_SUPERADMIN_EMAIL').toLowerCase();
  const superPassword = requireEnv('SEED_SUPERADMIN_PASSWORD');
  const staffPassword = requireEnv('SEED_DEMO_STAFF_PASSWORD');

  // 1. Super admin (password only set on first create; re-runs never overwrite a changed password)
  const superAdmin = await prisma.user.upsert({
    where: { email: superEmail },
    update: { platformRole: 'SUPER_ADMIN', isActive: true, deletedAt: null },
    create: {
      name: 'Super Admin',
      email: superEmail,
      passwordHash: await bcrypt.hash(superPassword, BCRYPT_COST),
      platformRole: 'SUPER_ADMIN',
    },
  });
  console.log(`✔ Super admin: ${superAdmin.email}`);

  // 2. Demo restaurant
  let restaurant = await prisma.restaurant.findUnique({ where: { slug: 'demo' } });
  if (restaurant) {
    console.log('• Demo Bistro already exists — skipping menu and tables');
  } else {
    restaurant = await prisma.$transaction(
      async (tx) => {
        const r = await tx.restaurant.create({
          data: {
            name: 'Demo Bistro',
            slug: 'demo',
            status: 'ACTIVE',
            orderingMode: 'BOTH',
            address: '12 MG Road, Bengaluru',
            phone: '+91 80000 00000',
            taxPercent: 5,
            theme: cyanFreshTheme,
            createdById: superAdmin.id,
          },
        });

        for (const [ci, category] of menu.entries()) {
          const cat = await tx.menuCategory.create({
            data: { restaurantId: r.id, name: category.name, sortOrder: ci },
          });
          await tx.dish.createMany({
            data: category.dishes.map((d, di) => ({
              restaurantId: r.id,
              categoryId: cat.id,
              sortOrder: di,
              isFeatured: d.isFeatured ?? false,
              name: d.name,
              description: d.description,
              priceInPaise: d.priceInPaise,
              isVeg: d.isVeg,
              spiceLevel: d.spiceLevel,
              prepTimeMins: d.prepTimeMins,
            })),
          });
        }

        await tx.table.createMany({
          data: Array.from({ length: 5 }, (_, i) => ({
            restaurantId: r.id,
            label: `T${i + 1}`,
            seats: i < 3 ? 4 : 2,
            qrToken: nanoid(12),
          })),
        });

        return r;
      },
      { maxWait: 10_000, timeout: 60_000 },
    ); // generous: ~10 sequential round trips to a remote Neon region
    const dishCount = menu.reduce((n, c) => n + c.dishes.length, 0);
    console.log(`✔ Demo Bistro: ${menu.length} categories, ${dishCount} dishes, 5 tables`);
  }

  // 3. One user per restaurant role
  const staffHash = await bcrypt.hash(staffPassword, BCRYPT_COST);
  for (const s of demoStaff) {
    const user = await prisma.user.upsert({
      where: { email: s.email },
      update: { isActive: true, deletedAt: null },
      create: { name: s.name, email: s.email, passwordHash: staffHash },
    });
    await prisma.restaurantMember.upsert({
      where: { userId_restaurantId: { userId: user.id, restaurantId: restaurant.id } },
      update: { role: s.role, isActive: true },
      create: { userId: user.id, restaurantId: restaurant.id, role: s.role },
    });
    console.log(`✔ ${s.role.padEnd(7)} ${s.email}`);
  }
}

main()
  .then(() => console.log('Seed complete.'))
  .catch((err: unknown) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
