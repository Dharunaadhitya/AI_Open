import type {
  Ball,
  BatterStat,
  BowlerStat,
  InningsSummary,
  Match,
  OverSummary,
} from '../types/cricket';

export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function deriveInningsSummary(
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
    let b = batterMap.get(name);
    if (!b) {
      b = {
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
      batterMap.set(name, b);
    }
    return b;
  };

  const ensureBowler = (name: string): BowlerStat => {
    let bw = bowlerMap.get(name);
    if (!bw) {
      bw = {
        name,
        legalBalls: 0,
        overs: '0.0',
        runsConceded: 0,
        wickets: 0,
        economy: 0,
      };
      bowlerMap.set(name, bw);
    }
    return bw;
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
    if (b.extraType !== 'WIDE') striker.balls += 1;
    if (b.batsmanRuns === 4) striker.fours += 1;
    if (b.batsmanRuns === 6) striker.sixes += 1;

    if (b.wicket && b.dismissedPlayer) {
      const out = ensureBatter(b.dismissedPlayer);
      out.isOut = true;
      out.dismissal = b.wicketType || 'Out';
    }

    const bowler = ensureBowler(b.bowler);
    if (b.isLegal) bowler.legalBalls += 1;
    const bowlerRuns =
      b.extraType === 'BYE' || b.extraType === 'LEG_BYE' ? b.batsmanRuns : b.totalRuns;
    bowler.runsConceded += bowlerRuns;
    if (b.wicket && b.wicketType !== 'Run Out') bowler.wickets += 1;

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

  for (const bw of bowlerMap.values()) {
    bw.overs = formatOvers(bw.legalBalls);
    bw.economy =
      bw.legalBalls > 0 ? Number(((bw.runsConceded * 6) / bw.legalBalls).toFixed(2)) : 0;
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
    const needed = Math.max(0, target - runs);
    requiredRunRate =
      remainingBalls > 0 ? Number(((needed * 6) / remainingBalls).toFixed(2)) : 0;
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

export function deriveCurrentInnings(match: Match, balls: Ball[]): InningsSummary {
  return deriveInningsSummary(
    balls,
    match.currentInnings,
    match.battingTeam,
    match.bowlingTeam,
    match.oversPerInnings,
    match.target
  );
}
