import type { WebOrderQuote, WebOrderResult } from '../phone/web/commerce';
import { webButton, webElement as make } from './phone-web-elements';

const yen = (amount: number) => `${amount.toLocaleString('ja-JP')}円`;

export function renderWebOrder(quote: WebOrderQuote, purchase: () => WebOrderResult): HTMLElement {
  const root = make('section', 'phone-web-order', '');
  root.setAttribute('aria-label', '自転車の注文');
  root.append(make('p', 'phone-web-order-product', quote.product),
    make('p', 'phone-web-order-price', yen(quote.priceYen)),
    make('p', 'phone-web-order-budget', `購入予算 ${yen(quote.budgetYen)}`));
  const panel = make('div', 'phone-web-order-actions', '');
  const message = make('p', 'phone-web-order-message', quote.message);
  message.setAttribute('role', 'status');
  const showStart = () => {
    const order = webButton('注文へ進む', () => {
      const description = make('p', 'phone-web-order-confirmation',
        `${quote.seller}に${yen(quote.priceYen)}で注文します。予算の残りは${yen(quote.budgetYen - quote.priceYen)}です。`);
      const confirm = webButton('注文を確定する', () => {
        if (confirm.disabled) return;
        confirm.disabled = true;
        const result = purchase();
        message.textContent = result.message;
        if (result.ok) panel.replaceChildren(make('p', 'phone-web-order-complete', '注文完了'));
        else { showStart(); panel.querySelector('button')?.focus(); }
      }, 'phone-web-order-confirm');
      const cancel = webButton('戻る', () => { showStart(); panel.querySelector('button')?.focus(); }, 'phone-web-order-cancel');
      panel.replaceChildren(description, confirm, cancel);
      cancel.focus({ preventScroll: true });
    }, 'phone-web-order-start');
    order.disabled = !quote.available;
    panel.replaceChildren(order);
  };
  showStart();
  root.append(message, panel);
  return root;
}
