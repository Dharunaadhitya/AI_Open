import bcrypt from 'bcryptjs';
import { prisma } from '../src/config/db.js';
import { env } from '../src/config/env.js';
export async function seedDatabase() {
    const adminPasswordHash = await bcrypt.hash(env.adminPassword, 10);
    const admin = await prisma.user.upsert({
        where: { email: env.adminEmail.toLowerCase() },
        update: {
            role: 'admin',
        },
        create: {
            name: 'Krikbuzz Admin',
            email: env.adminEmail.toLowerCase(),
            passwordHash: adminPasswordHash,
            role: 'admin',
        },
    });
    const demoMatch = await prisma.match.upsert({
        where: { id: 'demo' },
        update: {},
        create: {
            id: 'demo',
            teamAName: 'India',
            teamAShort: 'IND',
            teamAColor: '#36C9E8',
            teamBName: 'Australia',
            teamBShort: 'AUS',
            teamBColor: '#C6F36A',
            tournament: 'AI Open T20 Champions Trophy',
            venue: 'Wankhede Stadium, Mumbai',
            status: 'LIVE',
            currentInnings: 1,
            oversPerInnings: 20,
            battingTeam: 'IND',
            bowlingTeam: 'AUS',
            simulatorActive: true,
        },
    });
    console.log('Seeded admin:', admin.email);
    console.log('Seeded match:', demoMatch.id);
}
// Run when invoked directly via tsx prisma/seed.ts
const isMain = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isMain) {
    seedDatabase()
        .then(async () => {
        await prisma.$disconnect();
        process.exit(0);
    })
        .catch(async (err) => {
        console.error('Seed failed:', err);
        await prisma.$disconnect();
        process.exit(1);
    });
}
//# sourceMappingURL=seed.js.map