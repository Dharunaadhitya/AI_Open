import type { Ball, Match } from '@prisma/client';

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

export function formatOvers(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

export function computeInningsSummary(
  balls: Ball[],
  innings: number,
  battingTeam: string,
  bowlingTeam: string,
  oversPerInnings: number,
  target: number | null
): InningsSummary {
  const inningsBalls = balls
    .filter((b) => b.innings === innings)
    .sort((a, b) => a.seq - b.seq);

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  const batterMap = new Map<string, BatterStat>();
  const bowlerMap = new Map<string, BowlerStat>();
  const overMap = new Map<number, OverSummary>();

  const ensureBatter = (name: string): BatterStat => {
    let entry = batterMap.get(name);
    if (!entry) {
      entry = {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        dismissal: null,
        isStriker: false,
        isNonStriker: false,
      };
      batterMap.set(name, entry);
    }
    return entry;
  };

  const ensureBowler = (name: string): BowlerStat => {
    let entry = bowlerMap.get(name);
    if (!entry) {
      entry = {
        name,
        legalBalls: 0,
        overs: '0.0',
        runsConceded: 0,
        wickets: 0,
        economy: 0,
      };
      bowlerMap.set(name, entry);
    }
    return entry;
  };

  let lastStriker = '';
  let lastNonStriker = '';

  for (const b of inningsBalls) {
    runs += b.totalRuns;
    if (b.wicket) wickets += 1;
    if (b.isLegal) legalBalls += 1;

    const striker = ensureBatter(b.striker);
    ensureBatter(b.nonStriker);

    striker.runs += b.batsmanRuns;
    // Wides do not count as balls faced by the batter; no-balls and legal balls do
    if (b.extraType !== 'WIDE') {
      striker.balls += 1;
    }
    if (b.batsmanRuns === 4) striker.fours += 1;
    if (b.batsmanRuns === 6) striker.sixes += 1;

    if (b.wicket && b.dismissedPlayer) {
      const outBatter = ensureBatter(b.dismissedPlayer);
      outBatter.isOut = true;
      outBatter.dismissal = b.wicketType || 'Out';
    }

    const bowler = ensureBowler(b.bowler);
    if (b.isLegal) bowler.legalBalls += 1;
    // Bowler concedes all runs except byes & leg-byes
    const bowlerRuns =
      b.extraType === 'BYE' || b.extraType === 'LEG_BYE' ? b.batsmanRuns : b.totalRuns;
    bowler.runsConceded += bowlerRuns;
    if (b.wicket && b.wicketType !== 'Run Out') {
      bowler.wickets += 1;
    }

    const ov = overMap.get(b.over) || { over: b.over, runs: 0, wickets: 0 };
    ov.runs += b.totalRuns;
    if (b.wicket) ov.wickets += 1;
    overMap.set(b.over, ov);

    lastStriker = b.striker;
    lastNonStriker = b.nonStriker;
  }

  for (const bat of batterMap.values()) {
    bat.strikeRate = bat.balls > 0 ? Number(((bat.runs * 100) / bat.balls).toFixed(1)) : 0;
    bat.isStriker = !bat.isOut && bat.name === lastStriker;
    bat.isNonStriker = !bat.isOut && bat.name === lastNonStriker;
  }

  for (const bowl of bowlerMap.values()) {
    bowl.overs = formatOvers(bowl.legalBalls);
    bowl.economy =
      bowl.legalBalls > 0 ? Number(((bowl.runsConceded * 6) / bowl.legalBalls).toFixed(2)) : 0;
  }

  const currentOverNumber = Math.floor(legalBalls / 6) + 1;
  const lastBall = inningsBalls[inningsBalls.length - 1];
  const displayOver =
    lastBall && legalBalls % 6 === 0 && lastBall.over < currentOverNumber
      ? lastBall.over
      : currentOverNumber;

  const currentOverBalls = inningsBalls.filter((b) => b.over === displayOver);

  const runRate = legalBalls > 0 ? Number(((runs * 6) / legalBalls).toFixed(2)) : 0;
  let requiredRunRate: number | null = null;
  if (innings === 2 && target !== null) {
    const remainingBalls = Math.max(0, oversPerInnings * 6 - legalBalls);
    const runsNeeded = Math.max(0, target - runs);
    requiredRunRate =
      remainingBalls > 0 ? Number(((runsNeeded * 6) / remainingBalls).toFixed(2)) : 0;
  }

  return {
    innings,
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    currentOverNumber,
    runRate,
    requiredRunRate,
    target: innings === 2 ? target : null,
    batsmen: Array.from(batterMap.values()),
    bowlers: Array.from(bowlerMap.values()),
    currentOverBalls,
    overBreakdown: Array.from(overMap.values()).sort((a, b) => a.over - b.over),
  };
}

export function buildMatchSnapshot(match: Match, balls: Ball[]): MatchSnapshot {
  const sorted = [...balls].sort((a, b) => a.seq - b.seq);
  const lastSeq = sorted.length > 0 ? sorted[sorted.length - 1].seq : 0;

  const inn1Batting = match.currentInnings === 1 ? match.battingTeam : match.bowlingTeam;
  const inn1Bowling = match.currentInnings === 1 ? match.bowlingTeam : match.battingTeam;

  const innings1Balls = sorted.filter((b) => b.innings === 1);
  const innings2Balls = sorted.filter((b) => b.innings === 2);

  const innings1 =
    innings1Balls.length > 0 || match.currentInnings === 1
      ? computeInningsSummary(
          sorted,
          1,
          inn1Batting,
          inn1Bowling,
          match.oversPerInnings,
          null
        )
      : null;

  const innings2 =
    innings2Balls.length > 0 || match.currentInnings === 2
      ? computeInningsSummary(
          sorted,
          2,
          match.battingTeam,
          match.bowlingTeam,
          match.oversPerInnings,
          match.target
        )
      : null;

  const currentInnings =
    match.currentInnings === 2 && innings2
      ? innings2
      : innings1 ||
        computeInningsSummary(
          [],
          1,
          match.battingTeam,
          match.bowlingTeam,
          match.oversPerInnings,
          null
        );

  return {
    match,
    lastSeq,
    currentInnings,
    innings1,
    innings2,
  };
}
