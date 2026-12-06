/**
 * 本編の BGM：最初の操作で鳴らし始め、M キーでミュートを切り替え、タブが隠れている間は止める。
 * 人生の振り返り画面（エンディング）を開いている間は、町の曲を止めてエンディングの曲を鳴らす。
 */
import { ENDING_THEME, TOWN_THEME } from './song';
import { BgmPlayer } from './synth';

export const MUTE_KEY = 'KeyM';

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

export interface Bgm {
  /** true でエンディングの曲を頭から鳴らし、false で止めて町の曲を続きから鳴らす。 */
  setEnding(on: boolean): void;
}

export function installBgm(onMuteChange: (muted: boolean) => void): Bgm {
  const player = new BgmPlayer(TOWN_THEME);
  const ending = new BgmPlayer(ENDING_THEME);
  let inEnding = false;
  const start = () => {
    if (!document.hidden && !inEnding) player.play();
    for (const type of ['pointerdown', 'keydown'] as const) window.removeEventListener(type, start, true);
  };
  for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, start, true);

  window.addEventListener('keydown', event => {
    if (event.code !== MUTE_KEY || event.repeat || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
    player.setMuted(!player.isMuted);
    ending.setMuted(player.isMuted);
    onMuteChange(player.isMuted);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { player.suspend(); ending.suspend(); } else (inEnding ? ending : player).resume();
  });
  return {
    setEnding(on) {
      if (on === inEnding) return;
      inEnding = on;
      if (on) {
        player.suspend();
        ending.play();
      } else {
        ending.stop();
        if (player.isPlaying) player.resume(); else player.play();
      }
    },
  };
}
