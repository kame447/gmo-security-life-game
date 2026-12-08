/**
 * パソコン画面の出来事が、ゲームの状態を読むための窓口（main.ts が起動時に設定する）。
 * 設定されていない（テストや確認ページ）ときは、何も持っていない状態として扱う。
 */
export interface PcContext {
  /** ゲーム内アプリに設定済みのパスワードの照合用の値。 */
  passwordTokens(): readonly string[];
  /** プレイヤーの呼び名。 */
  playerName(): string;
}

let context: PcContext = { passwordTokens: () => [], playerName: () => 'あなた' };

export function setPcContext(next: Partial<PcContext>): void { context = { ...context, ...next }; }
export function pcContext(): PcContext { return context; }
