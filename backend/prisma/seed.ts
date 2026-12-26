import { prisma } from '../src/config/db.js';
import { seedDatabase } from '../src/config/seed.js';

seedDatabase()
  .then(async ({ admin, demoMatch }) => {
    console.log('Seeded admin:', admin.email);
    console.log('Seeded match:', demoMatch.id);
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('Seed failed:', err);
    await prisma.$disconnect();
    process.exit(1);
  });
