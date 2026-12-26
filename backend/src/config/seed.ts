import bcrypt from 'bcryptjs';
import { prisma } from './db.js';
import { env } from './env.js';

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

  return { admin, demoMatch };
}
