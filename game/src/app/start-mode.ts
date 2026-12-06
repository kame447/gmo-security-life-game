import type { PlayerAppearance } from '../core/appearance';
import type { LifeProfile } from '../life';

export interface CharacterCreation {
  profile: LifeProfile;
  appearance: PlayerAppearance;
  /** 主人公の名前（無害化済み。空なら「あなた」と呼ばれる）。 */
  name?: string;
}

export type StartRequest = { mode: 'new'; character: CharacterCreation } | { mode: 'continue' };

let requested: StartRequest | undefined;

/** 保存の確認を終えたタイトル画面から、本編の初期化へ渡す。 */
export function requestStart(request: StartRequest): void {
  requested = request;
}

export function startRequest(): StartRequest | undefined {
  return requested;
}
