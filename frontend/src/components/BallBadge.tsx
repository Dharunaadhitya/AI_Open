import type { Ball } from '../types/cricket';

export function getBallOutcomeLabel(ball: Ball): string {
  if (ball.wicket) return 'W';
  if (ball.extraType === 'WIDE') return ball.totalRuns > 1 ? `${ball.totalRuns}wd` : 'Wd';
  if (ball.extraType === 'NO_BALL') return ball.totalRuns > 1 ? `${ball.totalRuns}nb` : 'Nb';
  if (ball.extraType === 'BYE') return `${ball.totalRuns}b`;
  if (ball.extraType === 'LEG_BYE') return `${ball.totalRuns}lb`;
  if (ball.batsmanRuns === 0) return '•';
  return String(ball.batsmanRuns);
}

export function BallBadge({ ball, size = 'md' }: { ball: Ball; size?: 'sm' | 'md' }) {
  const label = getBallOutcomeLabel(ball);

  let style = 'bg-[#1B2537] text-[#929BAD] border-[#2A3750]';
  if (ball.wicket) {
    style = 'bg-[#FF5D68]/20 text-[#FF5D68] border-[#FF5D68]/50 font-bold';
  } else if (ball.batsmanRuns === 6) {
    style = 'bg-[#C6F36A]/20 text-[#C6F36A] border-[#C6F36A]/50 font-bold';
  } else if (ball.batsmanRuns === 4) {
    style = 'bg-[#36C9E8]/20 text-[#36C9E8] border-[#36C9E8]/50 font-bold';
  } else if (ball.extraType === 'WIDE' || ball.extraType === 'NO_BALL') {
    style = 'bg-amber-500/15 text-amber-300 border-amber-500/40';
  } else if (ball.totalRuns > 0) {
    style = 'bg-[#202B3F] text-[#F5F7FA] border-[#2E3C56] font-semibold';
  }

  const dims = size === 'sm' ? 'h-7 min-w-7 px-1.5 text-xs' : 'h-9 min-w-9 px-2 text-xs';

  return (
    <span
      title={`Over ${ball.over - 1}.${ball.ball} — ${ball.striker} vs ${ball.bowler}`}
      className={`inline-flex items-center justify-center rounded-lg border font-mono-num transition-transform ${dims} ${style}`}
    >
      {label}
    </span>
  );
}
