import { TRAIN_HEIGHT_PX, TRAIN_LENGTH_PX } from './car';

/** These are prototype presentation values, not an agreed timetable. */
export interface TownTrainConfig {
  readonly intervalSeconds: number;
  readonly speedPixelsPerSecond: number;
  readonly lengthPixels: number;
  readonly heightPixels: number;
}

/**
 * 検証用の上書き（20〜300秒）。ブラウザでは URL の trainInterval、Node では環境変数 SLG_TRAIN_INTERVAL。
 * 電車を待つブラウザ E2E を短くするためのもので、通常のプレイでは使わない。
 */
function intervalOverride(): number | undefined {
  const fromUrl = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('trainInterval') : null;
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  const fromEnv = env?.SLG_TRAIN_INTERVAL;
  const value = Number(fromUrl ?? fromEnv);
  return Number.isFinite(value) && value >= 20 && value <= 300 ? value : undefined;
}

export const TOWN_TRAIN_PROTOTYPE: Readonly<TownTrainConfig> = Object.freeze({
  // 仮値。全踏切に連続8秒以上の歩行可能時間を確保する（crossing-gates.test.ts）。
  // 試遊で「電車が来すぎて踏切で何度も止められる」と指摘があり、30秒から90秒に間引いた。
  intervalSeconds: intervalOverride() ?? 90,
  speedPixelsPerSecond: 160,
  lengthPixels: TRAIN_LENGTH_PX,
  heightPixels: TRAIN_HEIGHT_PX,
});

export function validateTrainConfig(config: Readonly<TownTrainConfig>): void {
  const values = [config.intervalSeconds, config.speedPixelsPerSecond, config.lengthPixels, config.heightPixels];
  if (values.some(value => !Number.isFinite(value) || value <= 0)) throw new Error('Train values must be positive and finite');
  if (config.lengthPixels < 20 || config.heightPixels < 12) throw new Error('Train dimensions are too small to draw');
  const spacing = config.intervalSeconds * config.speedPixelsPerSecond;
  if (!Number.isFinite(spacing) || spacing < config.lengthPixels) throw new Error('Train interval must leave room between trains');
}
