/** 会話の進行状態。表示は UI 側、どの台詞を出すかはイベント側（MapEventSink）が決める。 */
export type DialogVoice = 'character' | 'inner' | 'narration' | 'system';
export type DialogLine = string | { text: string; voice: DialogVoice; speaker?: string };
export type DialogSource = { voice: DialogVoice; speaker?: string };
export interface DialogReply { speaker?: string; lines: string[]; sources?: (DialogSource | undefined)[]; seat?: true }
export interface DialogState extends DialogReply { speaker: string; index: number }

export const systemLine = (text: string, speaker = 'お知らせ'): DialogLine => ({ text, voice: 'system', speaker });
export const innerLine = (text: string): DialogLine => ({ text, voice: 'inner' });
export const narrationLine = (text: string): DialogLine => ({ text, voice: 'narration' });
export const characterLine = (text: string, speaker?: string): DialogLine => ({ text, voice: 'character', speaker });

export function dialogReply(speaker: string | undefined, content: readonly DialogLine[]): DialogReply {
  const lines = content.map(line => typeof line === 'string' ? line : line.text);
  const sources = content.some(line => typeof line !== 'string')
    ? content.map(line => typeof line === 'string' ? undefined : { voice: line.voice, speaker: line.speaker }) : undefined;
  return { speaker, lines, ...(sources ? { sources } : {}) };
}

export function dialogLineSource(dialog: DialogState, index = dialog.index): Required<DialogSource> {
  const source = dialog.sources?.[index];
  const voice = source?.voice ?? (dialog.speaker === '自分' ? 'inner' : dialog.speaker ? 'character' : 'system');
  return { voice, speaker: source?.speaker ?? (voice === 'inner' ? '自分' : voice === 'system' ? 'お知らせ'
    : voice === 'narration' ? '結果' : dialog.speaker) };
}

export class DialogController {
  current: DialogState | null = null;

  /** Opens a dialog; returns false (and stays closed) when there is nothing to say. */
  open(speaker: string, lines: readonly string[], sources?: DialogReply['sources']): boolean {
    if (!lines.length) return false;
    this.current = { speaker, lines: [...lines], index: 0, ...(sources ? { sources } : {}) };
    return true;
  }

  /** Shows the next line, closing after the last one. */
  advance(): void {
    if (!this.current) return;
    this.current.index++;
    if (this.current.index >= this.current.lines.length) this.current = null;
  }

  close(): void { this.current = null; }
}
