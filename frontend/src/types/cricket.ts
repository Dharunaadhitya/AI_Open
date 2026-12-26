export type UserRole = 'fan' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export type ExtraType = 'NONE' | 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE';

export interface Match {
  id: string;
  teamAName: string;
  teamAShort: string;
  teamAColor: string;
  teamBName: string;
  teamBShort: string;
  teamBColor: string;
  tournament: string;
  venue: string;
  status: 'UPCOMING' | 'LIVE' | 'INNINGS_BREAK' | 'COMPLETED';
  currentInnings: number;
  oversPerInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  target: number | null;
  simulatorActive: boolean;
}

export interface Ball {
  id: string;
  matchId: string;
  innings: number;
  seq: number;
  over: number;
  ball: number;
  striker: string;
  nonStriker: string;
  bowler: string;
  batsmanRuns: number;
  extraRuns: number;
  extraType: ExtraType;
  totalRuns: number;
  wicket: boolean;
  wicketType: string | null;
  dismissedPlayer: string | null;
  isLegal: boolean;
  commentary: string | null;
  createdAt: string;
}

export interface BatterStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal: string | null;
  isStriker: boolean;
  isNonStriker: boolean;
}

export interface BowlerStat {
  name: string;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  economy: number;
}

export interface OverSummary {
  over: number;
  runs: number;
  wickets: number;
}

export interface InningsSummary {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  currentOverNumber: number;
  runRate: number;
  requiredRunRate: number | null;
  target: number | null;
  batsmen: BatterStat[];
  bowlers: BowlerStat[];
  currentOverBalls: Ball[];
  overBreakdown: OverSummary[];
}

export interface MatchSnapshot {
  match: Match;
  lastSeq: number;
  currentInnings: InningsSummary;
  innings1: InningsSummary | null;
  innings2: InningsSummary | null;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface Prediction {
  id: string;
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  points: number | null;
  actualRuns: number | null;
  scored: boolean;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  matchId: string;
  text: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    role: UserRole;
  };
}
