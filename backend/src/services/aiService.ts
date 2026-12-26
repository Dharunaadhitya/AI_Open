import { Ball } from '@prisma/client';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { prisma } from '../config/db.js';
import { broadcastMatchEvent } from '../ws/wsServer.js';
import { buildMatchSnapshot } from './scoreEngine.js';

interface LlmOptions {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

async function callGemini(opts: LlmOptions): Promise<string | null> {
  if (!env.geminiApiKey) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? 6000);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      env.geminiApiKey
    )}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: opts.userPrompt }] }],
        generationConfig: {
          maxOutputTokens: opts.maxTokens ?? 180,
          temperature: opts.temperature ?? 0.4,
        },
      }),
    });

    if (!res.ok) {
      logger.warn('Gemini API returned non-OK status', { status: res.status });
      return null;
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch (err) {
    logger.warn('Gemini API call failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function callGroq(opts: LlmOptions): Promise<string | null> {
  if (!env.groqApiKey) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? 5000);

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.groqApiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: 'openai/gpt-oss-20b',
        messages: [
          { role: 'system', content: opts.systemPrompt },
          { role: 'user', content: opts.userPrompt },
        ],
        max_tokens: opts.maxTokens ?? 180,
        temperature: opts.temperature ?? 0.4,
      }),
    });

    if (!res.ok) {
      logger.warn('Groq API returned non-OK status', { status: res.status });
      return null;
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function callOpenRouter(opts: LlmOptions): Promise<string | null> {
  if (!env.openRouterApiKey) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? 5000);

  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.openRouterApiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: 'meta-llama/llama-3.1-8b-instruct:free',
        messages: [
          { role: 'system', content: opts.systemPrompt },
          { role: 'user', content: opts.userPrompt },
        ],
        max_tokens: opts.maxTokens ?? 180,
        temperature: opts.temperature ?? 0.4,
      }),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateWithLlm(opts: LlmOptions): Promise<string | null> {
  const gemini = await callGemini(opts);
  if (gemini) return gemini;
  const groq = await callGroq(opts);
  if (groq) return groq;
  return callOpenRouter(opts);
}

/**
 * Asynchronously generate 1-line grounded AI commentary for a delivery.
 * Never blocks ball persistence or initial WS broadcast.
 */
export function scheduleBallCommentary(ball: Ball): void {
  if (!env.geminiApiKey && !env.groqApiKey && !env.openRouterApiKey) {
    return; // Deterministic commentary already stored on ball creation
  }

  setImmediate(async () => {
    try {
      const prompt = JSON.stringify({
        over: `${ball.over - 1}.${ball.ball}`,
        striker: ball.striker,
        bowler: ball.bowler,
        batsmanRuns: ball.batsmanRuns,
        extraRuns: ball.extraRuns,
        extraType: ball.extraType,
        totalRuns: ball.totalRuns,
        wicket: ball.wicket,
        wicketType: ball.wicketType,
      });

      const aiText = await generateWithLlm({
        systemPrompt:
          'You are a crisp cricket commentator. Write ONE concise, engaging commentary sentence (max 20 words) using ONLY the provided JSON delivery data. Never invent player stats, records, match totals, emotions, or events not in the JSON.',
        userPrompt: `Delivery data: ${prompt}`,
        maxTokens: 60,
        temperature: 0.5,
        timeoutMs: 4000,
      });

      if (!aiText) return;

      const cleaned = aiText.replace(/^["']|["']$/g, '').trim();
      await prisma.ball.update({
        where: { id: ball.id },
        data: { commentary: cleaned },
      });

      await broadcastMatchEvent(ball.matchId, {
        type: 'commentary',
        seq: ball.seq,
        matchId: ball.matchId,
        data: {
          id: ball.id,
          seq: ball.seq,
          commentary: cleaned,
        },
      });
    } catch (err) {
      logger.debug('Background AI commentary skipped', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

// Deterministic fallback blocklist for chat security
const BLOCKED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(kill\s+yourself|kys|i\s+will\s+kill|bomb|terrorist|shoot\s+you)\b/i, reason: 'Threatening or violent content' },
  { pattern: /\b(fuck|fucking|motherfucker|bitch|asshole|bastard|cunt|dickhead|slut|whore)\b/i, reason: 'Profanity or abusive language' },
  { pattern: /\b(nigger|faggot|retard|chink|spic|kike)\b/i, reason: 'Hate speech or slur' },
  { pattern: /\b(scam|free\s+crypto|whatsapp\s+\+?\d{7,}|t\.me\/)\b/i, reason: 'Spam or suspicious link' },
];

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  source: 'rule' | 'ai';
}

export async function moderateChatMessage(text: string): Promise<ModerationResult> {
  // 1. Always run fast deterministic rules first (never bypassed even if AI fails)
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.pattern.test(text)) {
      return { allowed: false, reason: rule.reason, source: 'rule' };
    }
  }

  // 2. If LLM key is configured, run fast AI moderation check
  if (env.geminiApiKey || env.groqApiKey || env.openRouterApiKey) {
    const verdict = await generateWithLlm({
      systemPrompt:
        'You are a strict sports chat moderator. Classify the message as SAFE or BLOCK:<short reason>. Block hate speech, harassment, threats, slurs, explicit profanity, or spam. Allow normal cricket banter and excitement. Reply ONLY with SAFE or BLOCK:<reason>.',
      userPrompt: text,
      maxTokens: 30,
      temperature: 0,
      timeoutMs: 2500,
    });

    if (verdict && verdict.toUpperCase().startsWith('BLOCK')) {
      const reason = verdict.split(':').slice(1).join(':').trim() || 'Inappropriate message';
      return { allowed: false, reason, source: 'ai' };
    }
  }

  return { allowed: true, source: 'rule' };
}

/**
 * Grounded Ask the Match AI:
 * Queries PostgreSQL first, computes verified statistics, and passes ONLY verified context to LLM.
 */
export async function askTheMatch(matchId: string, question: string): Promise<string> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    return "I don't have enough match data to answer that question accurately yet.";
  }

  const balls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' },
  });

  if (balls.length === 0) {
    return "I don't have enough match data to answer that question accurately yet.";
  }

  const snapshot = buildMatchSnapshot(match, balls);
  const inn = snapshot.currentInnings;

  const topScorer = [...inn.batsmen].sort((a, b) => b.runs - a.runs)[0] || null;
  const topBowler =
    [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0] || null;
  const currentBatters = inn.batsmen.filter((b) => b.isStriker || b.isNonStriker);
  const prevOverNum = inn.currentOverNumber > 1 ? inn.currentOverNumber - 1 : inn.currentOverNumber;
  const prevOverBalls = balls.filter(
    (b) => b.innings === inn.innings && b.over === prevOverNum
  );

  const verifiedContext = {
    match: {
      teams: `${match.teamAName} (${match.teamAShort}) vs ${match.teamBName} (${match.teamBShort})`,
      tournament: match.tournament,
      venue: match.venue,
      status: match.status,
      currentInnings: match.currentInnings,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      score: `${inn.runs}/${inn.wickets}`,
      overs: inn.overs,
      runRate: inn.runRate,
      target: inn.target,
      runsRequired: inn.target !== null ? Math.max(0, inn.target - inn.runs) : null,
      requiredRunRate: inn.requiredRunRate,
    },
    topScorer: topScorer
      ? { name: topScorer.name, runs: topScorer.runs, balls: topScorer.balls }
      : null,
    topBowler: topBowler
      ? {
          name: topBowler.name,
          wickets: topBowler.wickets,
          overs: topBowler.overs,
          runsConceded: topBowler.runsConceded,
        }
      : null,
    currentBatters: currentBatters.map((b) => ({
      name: b.name,
      runs: b.runs,
      balls: b.balls,
      strikeRate: b.strikeRate,
      onStrike: b.isStriker,
    })),
    allBatsmen: inn.batsmen.map((b) => ({
      name: b.name,
      runs: b.runs,
      balls: b.balls,
      isOut: b.isOut,
    })),
    allBowlers: inn.bowlers.map((b) => ({
      name: b.name,
      overs: b.overs,
      runsConceded: b.runsConceded,
      wickets: b.wickets,
      economy: b.economy,
    })),
    previousOver: {
      overNumber: prevOverNum,
      totalRuns: prevOverBalls.reduce((s, b) => s + b.totalRuns, 0),
      wickets: prevOverBalls.filter((b) => b.wicket).length,
      outcomes: prevOverBalls.map((b) =>
        b.wicket
          ? `W(${b.dismissedPlayer})`
          : b.extraType !== 'NONE'
            ? `${b.totalRuns}${b.extraType === 'WIDE' ? 'wd' : 'nb'}`
            : `${b.totalRuns}`
      ),
    },
  };

  // Try LLM with strict grounding instructions
  const llmAnswer = await generateWithLlm({
    systemPrompt: `You are Krikbuzz Live's grounded Match AI Assistant.
STRICT RULES:
1. Answer ONLY using the VERIFIED_MATCH_DATA JSON provided below.
2. NEVER invent, estimate, or extrapolate any statistics, player records, or events not present in the JSON.
3. If the JSON does not contain enough information to answer the question accurately (for example, runs required when in 1st innings with no target, or questions unrelated to available match data), respond EXACTLY with:
"I don't have enough match data to answer that question accurately yet."
4. Keep your answer concise, factual, and clear (1-3 sentences).`,
    userPrompt: `VERIFIED_MATCH_DATA:\n${JSON.stringify(verifiedContext)}\n\nUSER_QUESTION: ${question}`,
    maxTokens: 160,
    temperature: 0.1,
    timeoutMs: 6000,
  });

  if (llmAnswer) return llmAnswer;

  // Deterministic grounded fallback when no LLM API key is configured
  const q = question.toLowerCase();
  if (q.includes('top scorer') || q.includes('most runs') || q.includes('highest')) {
    return topScorer
      ? `${topScorer.name} is the current top scorer with ${topScorer.runs} runs off ${topScorer.balls} balls.`
      : "I don't have enough match data to answer that question accurately yet.";
  }
  if (q.includes('wicket') && (q.includes('how many') || q.includes('fallen'))) {
    return `${inn.wickets} ${inn.wickets === 1 ? 'wicket has' : 'wickets have'} fallen so far (${inn.battingTeam} is ${inn.runs}/${inn.wickets} in ${inn.overs} overs).`;
  }
  if (q.includes('most wickets') || q.includes('best bowler') || q.includes('bowler')) {
    return topBowler
      ? `${topBowler.name} leads the bowling with ${topBowler.wickets} wicket(s) for ${topBowler.runsConceded} runs in ${topBowler.overs} overs.`
      : "I don't have enough match data to answer that question accurately yet.";
  }
  if (q.includes('run rate') || q.includes('rr')) {
    return `The current run rate for ${inn.battingTeam} is ${inn.runRate}${inn.requiredRunRate !== null ? `, with a required run rate of ${inn.requiredRunRate}` : ''}.`;
  }
  if (q.includes('required') || q.includes('need') || q.includes('target')) {
    if (inn.target === null) {
      return "I don't have enough match data to answer that question accurately yet.";
    }
    const needed = Math.max(0, inn.target - inn.runs);
    return `${inn.battingTeam} needs ${needed} more runs to reach the target of ${inn.target}.`;
  }
  if (q.includes('previous over') || q.includes('last over')) {
    return prevOverBalls.length > 0
      ? `In Over ${prevOverNum}, ${verifiedContext.previousOver.totalRuns} runs were scored with ${verifiedContext.previousOver.wickets} wicket(s) (${verifiedContext.previousOver.outcomes.join(', ')}).`
      : "I don't have enough match data to answer that question accurately yet.";
  }
  if (q.includes('current batter') || q.includes('striker') || q.includes('batsman')) {
    if (currentBatters.length === 0) {
      return "I don't have enough match data to answer that question accurately yet.";
    }
    return currentBatters
      .map((b) => `${b.name}${b.isStriker ? '*' : ''}: ${b.runs} (${b.balls})`)
      .join(' | ');
  }

  if (q.includes('score') || q.includes('status') || q.includes('innings')) {
    return `${inn.battingTeam} is ${inn.runs}/${inn.wickets} after ${inn.overs} overs (RR: ${inn.runRate}).`;
  }

  return "I don't have enough match data to answer that question accurately yet.";
}

export async function generateInningsHighlights(matchId: string): Promise<{ highlights: string[] }> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  const balls = await prisma.ball.findMany({ where: { matchId }, orderBy: { seq: 'asc' } });
  if (!match || balls.length === 0) {
    return { highlights: ['Match has just started — highlights will appear as overs progress.'] };
  }

  const snapshot = buildMatchSnapshot(match, balls);
  const inn = snapshot.currentInnings;
  const topBatter = [...inn.batsmen].sort((a, b) => b.runs - a.runs)[0];
  const topBowler = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0];
  const bigOver = [...inn.overBreakdown].sort((a, b) => b.runs - a.runs)[0];

  const fallback = [
    `${inn.battingTeam} stands at ${inn.runs}/${inn.wickets} in ${inn.overs} overs (RR ${inn.runRate}).`,
    topBatter
      ? `${topBatter.name} anchors the innings with ${topBatter.runs} runs off ${topBatter.balls} balls.`
      : 'Batters are building a partnership.',
    topBowler && topBowler.wickets > 0
      ? `${topBowler.name} has been the pick of the bowlers with ${topBowler.wickets}/${topBowler.runsConceded} (${topBowler.overs} ov).`
      : bigOver
        ? `Over ${bigOver.over} was the momentum-shifter with ${bigOver.runs} runs scored.`
        : 'Bowlers are keeping things tight.',
  ];

  const llm = await generateWithLlm({
    systemPrompt:
      'Summarize the cricket match in EXACTLY 3 short bullet highlights (one sentence each) using ONLY the provided verified data. Return 3 lines without numbering.',
    userPrompt: JSON.stringify({
      score: `${inn.battingTeam} ${inn.runs}/${inn.wickets} (${inn.overs})`,
      runRate: inn.runRate,
      topBatter,
      topBowler,
      bigOver,
    }),
    maxTokens: 150,
    temperature: 0.3,
    timeoutMs: 4000,
  });

  if (llm) {
    const lines = llm
      .split('\n')
      .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(Boolean)
      .slice(0, 3);
    if (lines.length === 3) return { highlights: lines };
  }

  return { highlights: fallback };
}
