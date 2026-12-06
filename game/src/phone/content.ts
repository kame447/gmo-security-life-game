import { SOFTWARE_UPDATE_SCREEN } from './software-update';

/** Local-only display definitions. All navigation targets are game-internal IDs. */
export interface PhoneLink { label: string; screenId: string; summary?: string; meta?: string }
export interface PhoneScreen {
  id: string;
  title: string;
  subtitle: string;
  layout: 'list' | 'message' | 'web' | 'page' | 'placeholder' | 'usage';
  paragraphs: readonly string[];
  links: readonly PhoneLink[];
}
export interface PhoneApp {
  id: string;
  label: string;
  icon: 'message' | 'mail' | 'web' | 'life' | 'friends' | 'data' | 'store' | 'camera' | 'game' | 'settings';
  tone: 'mint' | 'coral' | 'blue' | 'peach' | 'lilac' | 'slate';
  caption: string;
  requiresNetwork?: boolean;
  downloadable?: boolean;
  startScreenId: string;
  screens: readonly PhoneScreen[];
}
export interface PhoneNotification { id: string; title: string; text: string; appId: string; screenId: string }
export interface PhoneContent { apps: readonly PhoneApp[]; notifications: readonly PhoneNotification[] }

/** Provisional examples for exercising the interface, not story or event decisions. */
export const PHONE_CONTENT: PhoneContent = {
  apps: [
    { id: 'messages', label: 'メッセージ', icon: 'message', tone: 'mint', caption: 'おたより', startScreenId: 'inbox', screens: [
      { id: 'inbox', title: 'メッセージ', subtitle: '', layout: 'list', paragraphs: [],
        links: [{ label: 'サンプル', summary: 'こんにちは', screenId: 'example' }] },
      { id: 'example', title: 'サンプルのおたより', subtitle: 'メッセージ', layout: 'message',
        paragraphs: ['こんにちは。'], links: [] },
    ] },
    // The inbox itself comes from PhoneModel.mails; this screen only anchors navigation.
    { id: 'mail', label: 'メール', icon: 'mail', tone: 'coral', caption: '', startScreenId: 'inbox', screens: [
      { id: 'inbox', title: 'メール', subtitle: '', layout: 'list', paragraphs: [], links: [] },
    ] },
    { id: 'web', label: 'ウェブ', icon: 'web', tone: 'blue', caption: 'みてみる', requiresNetwork: true, startScreenId: 'home', screens: [
      { id: 'home', title: 'ウェブ', subtitle: 'ゲームのなかのページ', layout: 'web',
        paragraphs: [], links: [{ label: 'サンプルページ', screenId: 'example' }] },
      { id: 'example', title: 'サンプルページ', subtitle: 'ウェブ', layout: 'page',
        paragraphs: ['サンプルページ'], links: [] },
    ] },
    { id: 'life', label: 'くらし', icon: 'life', tone: 'peach', caption: 'じゅんび中', startScreenId: 'soon', screens: [
      { id: 'soon', title: 'くらし', subtitle: 'これからのアプリ', layout: 'placeholder',
        paragraphs: [], links: [] },
    ] },
    { id: 'store', label: 'ストア', icon: 'store', tone: 'lilac', caption: '', requiresNetwork: true, startScreenId: 'catalog', screens: [
      { id: 'catalog', title: 'アプリストア', subtitle: '', layout: 'list', paragraphs: [], links: [] },
    ] },
    { id: 'data', label: '通信', icon: 'data', tone: 'slate', caption: '', startScreenId: 'usage', screens: [
      { id: 'usage', title: '通信', subtitle: '', layout: 'usage', paragraphs: [], links: [] },
    ] },
    { id: 'settings', label: '設定', icon: 'settings', tone: 'slate', caption: '', startScreenId: 'main', screens: [
      { id: 'main', title: '設定', subtitle: '', layout: 'list', paragraphs: [],
        links: [{ label: 'ソフトウェアアップデート', screenId: SOFTWARE_UPDATE_SCREEN }] },
      { id: SOFTWARE_UPDATE_SCREEN, title: 'ソフトウェアアップデート', subtitle: '', layout: 'page', paragraphs: [], links: [] },
    ] },
    { id: 'picdays', label: 'PicDays', icon: 'camera', tone: 'coral', caption: '写真と日記', downloadable: true, requiresNetwork: true, startScreenId: 'feed', screens: [
      { id: 'feed', title: 'PicDays', subtitle: '', layout: 'list', paragraphs: [], links: [{ label: '設定', screenId: 'preferences' }] },
      { id: 'preferences', title: '設定', subtitle: '', layout: 'list', paragraphs: [], links: [] },
    ] },
    { id: 'class-puzzle', label: 'メモリンク', icon: 'game', tone: 'peach', caption: '記憶と駆け引きのカード対戦', downloadable: true, startScreenId: 'play', screens: [
      { id: 'play', title: 'メモリンク', subtitle: '', layout: 'page', paragraphs: [], links: [{ label: '設定', screenId: 'preferences' }] },
      { id: 'preferences', title: '設定', subtitle: '', layout: 'list', paragraphs: [], links: [] },
    ] },
  ],
  notifications: [{ id: 'sample', title: 'メッセージ', text: 'こんにちは', appId: 'messages', screenId: 'example' }],
};
