import { TILE } from '../core/coords';
import { projectWorld, type WorldProjection } from '../core/projection';
import { getItemDefinition } from '../data/items';
import { ClerkFlow } from '../shop/clerk-flow';
import { PointerOrigin } from '../shop/pointer-origin';
import type { ClerkContext } from '../shop/clerk-visit';
import type { ShopAssetsPort } from '../shop/purchase';
import { PLAYER_H, PLAYER_W } from '../render/player-sprite';
import { interiorProjectedBounds } from '../render/isometric-interior';
import { itemIcon } from './bag-hotbar/icons';
import './shop-panel.css';

/** 商品を選ぶ前に店員が出す案内。 */
export const SHOP_PROMPT = '何を買いますか？ 商品を選んでね。';

const yen = (amount: number) => `${amount.toLocaleString('ja-JP')}円`;
const ACTION = new Set(['KeyZ', 'Enter', 'Space']);
/** How long the clerk's greeting keeps the bar when the cursor is not moved. */
const GREETING_MS = 2000;

export interface ShopScene {
  stats: { zoom: number; camX: number; camY: number; projection?: WorldProjection };
  area: { width: number; height: number };
  playerX: number;
  playerY?: number;
}

type ScreenRect = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;
const overlaps = (a: ScreenRect, b: ScreenRect) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/**
 * Three separate boxes inside the drawn room: the wallet (top corner), the product list (the other side) and one bar
 * (bottom) that carries, one at a time, the clerk's words, the description of the product under the cursor, or the
 * purchase check.
 * The boxes follow the room's rectangle on screen and its pixel scale, and the list takes the side away from the player.
 */
export class ShopPanel {
  private readonly root = document.createElement('section');
  private readonly rows: HTMLButtonElement[] = [];
  private readonly pointerOrigin = new PointerOrigin<HTMLButtonElement>();
  private flow?: ClerkFlow;
  /** The cursor rests on the last row, which leaves the shop. */
  private onExit = false;
  /** The greeting keeps the bar until the cursor first moves, a product is decided or GREETING_MS passes. */
  private greeted = false;
  private greetingTimer = 0;
  /** Whether the pressed row already had the cursor when the pointer went down. */
  private pressedCursorRow = false;
  private pressedWithTouch = false;
  private layoutKey = '';
  private clerkFeet?: { x: number; y: number };
  private followFrame?: number;

  constructor(private readonly assets: ShopAssetsPort, private readonly onClose: () => void,
    private readonly onPurchase: () => void, private readonly scene: () => ShopScene,
    private readonly purchaseBlock?: (catalog: string, item: string, quantity: number, remaining: number) => string | undefined,
    private readonly onInsufficientFunds?: (price: number) => string | undefined) {
    this.root.id = 'shop-panel';
    this.root.className = 'shop-panel';
    this.root.hidden = true;
    this.root.tabIndex = -1;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '買い物');
    this.root.innerHTML = `
      <div class="shop-stage">
        <div class="shop-box shop-wallet"><span>所持金</span><strong id="shop-money"></strong></div>
        <div class="shop-box shop-list">
          <p id="shop-touch-help" class="shop-touch-help">商品をタップして選ぶ</p>
          <div id="shop-products" class="shop-products" role="group" aria-label="商品"></div>
          <span id="shop-below" class="shop-below" aria-hidden="true" hidden></span>
        </div>
        <div id="shop-conversation" class="shop-box shop-bar">
          <div id="shop-icon" class="shop-icon"></div>
          <div id="shop-info" class="shop-info">
            <p><span class="shop-speaker"></span><span id="shop-line"></span><span id="shop-result" role="status" hidden></span></p>
            <p id="shop-description"></p>
          </div>
          <section id="shop-checkout" class="shop-checkout" aria-label="購入の確認" hidden>
            <div class="shop-checkout-heading">
              <p class="shop-checkout-item"><strong id="shop-item-name"></strong><span id="shop-owned"></span></p>
              <p id="shop-notice" role="status" aria-live="polite" hidden></p>
            </div>
            <div class="shop-quantity" role="group" aria-label="個数">
              <button type="button" id="shop-less" data-action="less" aria-label="個数を減らす">−</button>
              <output id="shop-quantity" aria-live="polite"></output>
              <button type="button" id="shop-more" data-action="more" aria-label="個数を増やす">＋</button>
            </div>
            <dl class="shop-totals"><div><dt>合計</dt><dd id="shop-total"></dd></div>
              <div><dt>購入後</dt><dd id="shop-after"></dd></div></dl>
            <div class="shop-actions"><button type="button" id="shop-confirm" data-action="confirm">買う</button>
              <button type="button" id="shop-back" data-action="back">やめる</button></div>
          </section>
        </div>
      </div>`;
    document.addEventListener('pointerdown', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-action]') : null;
      const own = this.isOpen && button && !button.disabled && this.root.contains(button) ? button : undefined;
      this.pressedCursorRow = !!own && own.classList.contains('is-selected');
      this.pressedWithTouch = !!own && (event.pointerType === 'touch' || event.pointerType === 'pen');
      this.pointerOrigin.begin(own);
    }, { capture: true });
    document.addEventListener('pointercancel', () => this.pointerOrigin.reset(), { capture: true });
    this.root.addEventListener('click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-action]') : null;
      if (!button || button.disabled || !this.pointerOrigin.accept(button, event.detail)) return;
      // A deliberate touch opens the confirmation. Mouse/keyboard retain the cursor preview.
      // Payment always requires a separate confirmation gesture.
      const direct = event.detail !== 0 && this.pressedWithTouch;
      const again = event.detail === 0 ? button.classList.contains('is-selected') : this.pressedCursorRow;
      if (button.dataset.action === 'product' && this.flow?.phase === 'catalog' && (direct || again)) {
        this.change(() => {
          this.cursorTo(Number(button.dataset.index));
          this.endGreeting();
          this.flow!.reviewPurchase();
        });
      } else this.command(button.dataset.action!, Number(button.dataset.index));
    });
    this.el('#shop-products').addEventListener('scroll', () => this.markBelow());
    document.querySelector('#stage')!.append(this.root);
  }

  get isOpen(): boolean { return !this.root.hidden; }

  open(context: ClerkContext, clerkFeet?: { x: number; y: number }): void {
    if (this.isOpen) return;
    this.pointerOrigin.reset();
    this.flow = ClerkFlow.openShop(context.catalog, context.greeting, this.assets);
    this.onExit = false; this.greeted = true;
    window.clearTimeout(this.greetingTimer);
    this.greetingTimer = window.setTimeout(() => { if (this.isOpen && this.greeted) { this.endGreeting(); this.render(); } }, GREETING_MS);
    // Rows are drawn tighter for a mouse; touch screens keep 44px rows.
    this.root.classList.toggle('is-touch', navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches);
    const speaker = context.greeting.speaker.trim();
    this.text('.shop-speaker', speaker ? `${speaker}：` : '');
    this.el('#shop-products').replaceChildren(); this.rows.length = 0;
    const addRow = (action: string, name: string, price: string, index?: number) => {
      const row = document.createElement('button');
      row.type = 'button'; row.className = 'shop-product'; row.dataset.action = action;
      if (index === undefined) row.id = 'shop-exit'; else row.dataset.index = String(index);
      row.innerHTML = '<span class="shop-product-name"></span><span class="shop-price"></span>';
      row.querySelector('.shop-product-name')!.textContent = name;
      row.querySelector('.shop-price')!.textContent = price;
      this.el('#shop-products').append(row); this.rows.push(row);
    };
    context.catalog.offers.forEach((offer, index) =>
      addRow('product', getItemDefinition(offer.itemId)?.name ?? offer.itemId, yen(offer.priceYen), index));
    addRow('close', 'やめておく', '');
    this.clerkFeet = clerkFeet;
    this.root.hidden = false; this.render(); this.follow(); this.root.focus();
  }

  /** While open, keep the boxes on the room as the camera settles or the window changes. */
  private follow(): void {
    if (!this.isOpen) return;
    this.layout();
    this.followFrame = requestAnimationFrame(() => this.follow());
  }

  /**
   * Places the boxes on the visible part of the room, using live scene data supplied by the caller.
   */
  private layout(): void {
    const canvas = document.querySelector<HTMLCanvasElement>('#view')!, view = canvas.getBoundingClientRect();
    const origin = this.root.getBoundingClientRect(), { stats, area, playerX: worldPlayerX, playerY: worldPlayerY } = this.scene(), edge = 8;
    const unit = stats.zoom * view.width / canvas.width;
    const isometric = stats.projection === 'isometric';
    const bounds = isometric ? interiorProjectedBounds(area) : { x: 0, y: 0, width: area.width * TILE, height: area.height * TILE };
    const room = { x: view.x + (bounds.x - stats.camX) * unit, y: view.y + (bounds.y - stats.camY) * unit,
      w: bounds.width * unit, h: bounds.height * unit };
    const player = isometric ? projectWorld(worldPlayerX, worldPlayerY ?? 0) : { x: worldPlayerX, y: worldPlayerY ?? 0 };
    const playerX = view.x + (player.x - stats.camX) * unit;
    // The visible part of the room, grown around its centre to a usable minimum on small screens.
    const fit = (start: number, size: number, low: number, high: number, least: number) => {
      const from = Math.max(start, low), to = Math.min(start + size, high);
      const length = Math.min(high - low, Math.max(to - from, least));
      return { start: Math.min(high - length, Math.max(low, (from + to - length) / 2)), length };
    };
    const across = fit(room.x, room.w, view.x + edge, view.right - edge, 392);
    // A narrow column needs more height: the purchase check wraps onto more lines there.
    const down = fit(room.y, room.h, view.y + edge, view.bottom - edge, across.length < 420 ? 330 : 320);
    const scale = Math.max(unit, Math.min(1.75, across.length / 224));
    // PC の広い画面では文字が小さく見えたので、文字だけ上限を 3 倍（本文 21px）まで上げる。余白・枠・アイコンは scale のまま。
    const type = Math.max(scale, Math.min(3, across.length / 224));
    const mirrored = playerX > across.start + across.length / 2;
    const key = [across.start, across.length, down.start, down.length, scale, type, mirrored,
      unit, isometric, stats.camX, stats.camY, worldPlayerX, worldPlayerY ?? 0]
      .map(value => Math.round(Number(value) * 100)).join();
    if (key === this.layoutKey) return;
    this.layoutKey = key;
    const stage = this.el('.shop-stage').style;
    stage.left = `${Math.round(across.start - origin.x)}px`; stage.top = `${Math.round(down.start - origin.y)}px`;
    stage.width = `${Math.round(across.length)}px`; stage.height = `${Math.round(down.length)}px`;
    this.root.style.setProperty('--shop-unit', `${scale}px`);
    this.root.style.setProperty('--shop-type', `${type}px`);
    this.root.style.setProperty('--shop-line', `${Math.max(2, Math.round(scale))}px`);
    this.root.style.setProperty('--shop-bar', `${Math.round(down.length * .22)}px`);
    this.root.classList.toggle('is-mirrored', mirrored);
    if (isometric && worldPlayerY !== undefined) {
      // Wrapped purchase details can make the bottom bar taller on portrait
      // screens. Use free space below the room before covering either actor.
      const feet = [{ x: worldPlayerX, y: worldPlayerY }, ...(this.clerkFeet ? [this.clerkFeet] : [])];
      const lowestFeet = Math.max(...feet.map(p => view.y + (projectWorld(p.x, p.y).y - stats.camY) * unit));
      const frame = this.el('.shop-stage').getBoundingClientRect(), bar = this.el('#shop-conversation').getBoundingClientRect();
      const shift = Math.min(view.bottom - edge - frame.bottom, Math.max(0, lowestFeet + unit * 3 - bar.top));
      if (shift > 0) stage.top = `${Math.round(down.start + Math.ceil(shift) - origin.y)}px`;
    }
    this.placeWallet(view, stats, unit, worldPlayerX, worldPlayerY);
    if (this.flow?.phase !== 'confirm') this.rows[this.cursor]?.scrollIntoView?.({ block: 'nearest' });
    this.markBelow();
  }

  /** A small mark at the bottom of the list while more rows continue below. */
  private markBelow(): void {
    const list = this.el('#shop-products');
    // Room for the mark is kept only when the rows do not fit the box.
    this.el('.shop-list').classList.toggle('is-long', list.scrollHeight - list.clientHeight > 1);
    this.el('#shop-below').hidden = list.scrollHeight - list.scrollTop - list.clientHeight <= 1;
  }

  close(): void {
    if (!this.isOpen) return;
    if (this.followFrame !== undefined) cancelAnimationFrame(this.followFrame);
    this.followFrame = undefined;
    this.pointerOrigin.reset(); this.endGreeting();
    this.flow?.close(); this.root.hidden = true; this.onClose();
  }

  private endGreeting(): void { this.greeted = false; window.clearTimeout(this.greetingTimer); }

  handleKey(event: KeyboardEvent): void {
    if (!this.isOpen || !this.flow) return;
    if (event.code === 'Tab') { this.pointerOrigin.reset(); this.tab(event); return; }
    const directions: Record<string, number> = { ArrowUp: -1, KeyW: -1, ArrowDown: 1, KeyS: 1,
      ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
    if (!ACTION.has(event.code) && event.code !== 'Escape' && !directions[event.code]) return;
    this.pointerOrigin.reset();
    event.preventDefault();
    if (event.repeat) return;
    const flow = this.flow;
    if (event.code === 'Escape') {
      if (flow.phase === 'confirm') this.command('back'); else this.close();
      return;
    }
    if (ACTION.has(event.code)) {
      // The clerk's reply is only acknowledged; the same key press never starts another purchase.
      if (flow.phase === 'receipt') { this.command('acknowledge'); return; }
      const focused = document.activeElement instanceof HTMLButtonElement && this.root.contains(document.activeElement)
        ? document.activeElement : null;
      if (focused && !focused.disabled) {
        focused.click();
        return;
      }
      if (flow.phase === 'catalog') { if (this.onExit) this.close(); else this.command('review'); }
      else if (flow.phase === 'confirm') this.command(flow.choiceIndex ? 'back' : 'confirm');
      return;
    }
    const step = directions[event.code];
    if (flow.phase === 'confirm') {
      if (['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'].includes(event.code)) this.command(step > 0 ? 'more' : 'less');
      else this.change(() => flow.move(step));
    } else this.command('move', step);
    this.root.focus();
  }

  private command(action: string, index?: number): void {
    const flow = this.flow;
    if (!flow || !this.isOpen) return;
    if (action === 'close') { this.close(); return; }
    this.change(() => {
      if (flow.phase === 'receipt') flow.browseAgain();
      if (action === 'product') this.cursorTo(index!);
      else if (action === 'move') {
        const from = this.cursor < 0 && index! < 0 ? 0 : this.cursor;
        this.cursorTo((from + index! + this.rows.length) % this.rows.length);
      }
      else if (action === 'review' && !this.onExit && flow.offer) { this.endGreeting(); flow.reviewPurchase(); }
      else if (action === 'back' && flow.phase === 'confirm') flow.back();
      else if (action === 'confirm' && !this.button('#shop-confirm').disabled && flow.offer && !this.purchaseBlock?.(flow.catalog.id, flow.offer.itemId, flow.buyQuantity, flow.balanceAfterYen)) flow.confirmPurchase();
      else if (action === 'more' && !this.button('#shop-more').disabled) flow.setBuyQuantity(flow.buyQuantity + 1);
      else if (action === 'less' && !this.button('#shop-less').disabled) flow.setBuyQuantity(flow.buyQuantity - 1);
    });
  }

  /** Row index of the cursor; the last row leaves the shop. */
  private get cursor(): number { return this.onExit ? this.rows.length - 1 : this.flow!.selectedIndex; }

  private cursorTo(row: number): void {
    const flow = this.flow!;
    if (flow.phase !== 'catalog' || row === this.cursor) return;
    this.endGreeting();
    this.onExit = row === this.rows.length - 1;
    if (!this.onExit) flow.selectOffer(row);
  }

  private placeWallet(view: DOMRect, stats: ShopScene['stats'], unit: number, playerX: number, playerY?: number): void {
    const wallet = this.el('.shop-wallet');
    wallet.style.transform = '';
    wallet.style.width = '';
    if (!this.clerkFeet || playerY === undefined) return;
    const actors = [{ x: playerX, y: playerY }, this.clerkFeet].map(feet => {
      const point = stats.projection === 'isometric' ? projectWorld(feet.x, feet.y) : feet;
      const x = view.left + (point.x - stats.camX) * unit, y = view.top + (point.y - stats.camY) * unit;
      const halfWidth = (PLAYER_W / 2 + 1) * unit;
      return { left: x - halfWidth, right: x + halfWidth, top: y - (PLAYER_H + 4) * unit, bottom: y + unit };
    });
    const box = wallet.getBoundingClientRect();
    if (!actors.some(actor => overlaps(actor, box))) return;
    const frame = this.el('.shop-stage').getBoundingClientRect();
    const blockers = [...actors, this.el('.shop-list').getBoundingClientRect(), this.el('#shop-conversation').getBoundingClientRect()];
    const gap = 2;
    const findOffset = (box: DOMRect) => {
      const xs = [box.left, ...blockers.flatMap(rect => [rect.left - box.width - gap, rect.right + gap])];
      const ys = [box.top, ...blockers.map(rect => rect.bottom + gap)];
      let offset: { x: number; y: number; distance: number } | undefined;
      for (const top of ys) for (const left of xs) {
        const rect = { left, top, right: left + box.width, bottom: top + box.height };
        if (rect.left < frame.left || rect.right > frame.right || rect.top < frame.top || rect.bottom > frame.bottom ||
            blockers.some(blocker => overlaps(blocker, rect))) continue;
        const x = left - box.left, y = top - box.top, distance = Math.abs(x) + Math.abs(y);
        if (!offset || distance < offset.distance) offset = { x, y, distance };
      }
      return offset;
    };
    let offset = findOffset(box);
    if (!offset) {
      // During confirmation, the bottom bar leaves less vertical space.
      wallet.style.width = 'max-content';
      offset = findOffset(wallet.getBoundingClientRect());
    }
    if (offset) wallet.style.transform = `translate(${offset.x}px, ${offset.y}px)`;
    else wallet.style.width = '';
  }

  private change(action: () => void): void {
    const before = this.flow!.phase;
    action();
    if (before === 'confirm' && this.flow!.phase === 'receipt' && this.flow!.result?.ok) this.onPurchase();
    this.render();
    if (before !== this.flow!.phase || !this.root.contains(document.activeElement)) this.root.focus();
  }

  private render(): void {
    const flow = this.flow!, confirming = flow.phase === 'confirm', receipt = flow.phase === 'receipt';
    this.root.dataset.phase = flow.phase;
    this.layoutKey = '';
    this.el('#shop-touch-help').hidden = confirming;
    this.text('#shop-money', yen(flow.balanceYen));
    this.rows.forEach((row, index) => {
      row.classList.toggle('is-selected', index === this.cursor);
      row.setAttribute('aria-pressed', String(index === this.cursor));
      row.disabled = confirming;
    });
    const item = this.onExit ? undefined : flow.offer && getItemDefinition(flow.offer.itemId);
    // The bar carries one thing at a time: the clerk's words, the product under the cursor, or the purchase check.
    const greeting = this.greeted && flow.phase === 'catalog', speaking = greeting || receipt;
    this.el('#shop-icon').replaceChildren(...(item ? [itemIcon(item.id)] : []));
    // The confirmation already names the item. Give its quantity, totals and
    // actions the full bar width so portrait screens keep the actors visible.
    this.el('#shop-icon').hidden = confirming || speaking || !item;
    this.el('#shop-conversation').classList.toggle('is-plain', confirming || speaking || !item);
    this.el('#shop-description').hidden = speaking || !item;
    this.text('#shop-item-name', item?.name ?? '');
    this.text('#shop-description', item?.description ?? '');
    this.text('#shop-owned', `所持 ${flow.quantity}個`);
    this.el('#shop-info').hidden = confirming;
    this.el('#shop-checkout').hidden = !confirming;
    this.text('#shop-quantity', `${flow.buyQuantity}`);
    this.text('#shop-total', yen(flow.totalYen));
    this.text('#shop-after', flow.balanceAfterYen < 0 ? '—' : yen(flow.balanceAfterYen));
    const noRoom = !item || flow.quantity + flow.buyQuantity > item.maxQuantity;
    const restriction = flow.offer && this.purchaseBlock?.(flow.catalog.id, flow.offer.itemId, flow.buyQuantity, flow.balanceAfterYen);
    const notice = restriction || (noRoom ? 'これ以上 持てないよ。' : flow.balanceAfterYen < 0 ? `あと${yen(-flow.balanceAfterYen)}、たりないよ。` : '');
    // Buying excessive quantities is not a reason to receive additional allowance.
    const help = confirming && !restriction && !noRoom && flow.offer && flow.balanceYen < flow.offer.priceYen
      ? this.onInsufficientFunds?.(flow.offer.priceYen) : undefined;
    this.text('#shop-notice', [notice, help].filter(Boolean).join(' ')); this.el('#shop-notice').hidden = !notice;
    this.button('#shop-confirm').disabled = !!notice;
    this.button('#shop-less').disabled = flow.buyQuantity <= 1;
    this.button('#shop-more').disabled = !item || flow.buyQuantity >= Math.min(99, item.maxQuantity - flow.quantity);
    this.button('#shop-confirm').classList.toggle('is-cursor', flow.choiceIndex === 0);
    this.button('#shop-back').classList.toggle('is-cursor', flow.choiceIndex === 1);
    // Only the clerk's short first sentence is used as the greeting.
    // 挨拶のあと、商品を選ぶ前は「何を買いますか？」と案内する（2026-12-08 のテストプレイの指摘）。
    const prompt = flow.phase === 'catalog' && !greeting && !item && !this.onExit;
    this.text('#shop-line', prompt ? SHOP_PROMPT : (flow.greeting.lines[0] ?? '').match(/^[^。！？]*[。！？]?/)![0]);
    this.el('#shop-line').hidden = !greeting && !prompt; this.el('#shop-result').hidden = !receipt;
    this.el('.shop-speaker').hidden = !(speaking || prompt) || !this.el('.shop-speaker').textContent;
    if (flow.result) {
      const result = flow.result;
      this.text('#shop-result', result.ok ? `${item?.name ?? ''}を${result.boughtQuantity}個、どうぞ。` :
        result.reason === 'insufficient-funds' ? 'お金が たりないよ。' : result.reason === 'quantity-limit' ? 'これ以上 持てないよ。' : 'いまは 買えないみたい。');
    }
    if (!confirming) this.rows[this.cursor]?.scrollIntoView?.({ block: 'nearest' });
    this.markBelow();
  }

  private tab(event: KeyboardEvent): void {
    const buttons = [...this.root.querySelectorAll<HTMLButtonElement>('button')]
      .filter(button => !button.disabled && button.getClientRects().length > 0);
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();
    buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
  }
  private el(selector: string): HTMLElement { return this.root.querySelector<HTMLElement>(selector)!; }
  private button(selector: string): HTMLButtonElement { return this.root.querySelector<HTMLButtonElement>(selector)!; }
  private text(selector: string, value: string): void { this.el(selector).textContent = value; }
}
