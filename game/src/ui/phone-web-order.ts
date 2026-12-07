import type { WebOrderQuote, WebOrderResult, WebPaymentOption } from '../phone/web/commerce';
import { webFacts } from './phone-web-elements';

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text: string): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
};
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
  const button = (label: string, className: string) => {
    const item = make('button', className, label);
    item.type = 'button';
    return item;
  };
  const showStart = () => {
    const order = button('注文へ進む', 'phone-web-order-start');
    order.disabled = !quote.available;
    order.addEventListener('click', () => {
      const description = make('p', 'phone-web-order-confirmation',
        `${quote.seller}に${yen(quote.priceYen)}で注文します。予算の残りは${yen(quote.budgetYen - quote.priceYen)}です。`);
      const confirm = button('注文を確定する', 'phone-web-order-confirm');
      const cancel = button('戻る', 'phone-web-order-cancel');
      confirm.addEventListener('click', () => {
        if (confirm.disabled) return;
        confirm.disabled = true;
        const result = purchase();
        message.textContent = result.message;
        if (result.ok) panel.replaceChildren(make('p', 'phone-web-order-complete', '注文完了'));
        else { showStart(); panel.querySelector('button')?.focus(); }
      });
      cancel.addEventListener('click', () => { showStart(); panel.querySelector('button')?.focus(); });
      const method = make('p', 'phone-web-order-method', quote.paymentMethod ? 'お支払い方法：' + quote.paymentMethod : '');
      const simulation = make('p', 'phone-web-order-simulation', 'ゲーム内の注文です。実際の個人情報や支払い情報は送信しません。');
      const transfer = make('section', 'phone-web-order-transfer', '');
      const options = quote.paymentOptions ?? [];
      const paymentChoices = make('div', 'phone-web-payment-options', '');
      paymentChoices.setAttribute('role', 'group');
      paymentChoices.setAttribute('aria-label', 'お支払い方法');
      const applyPayment = (option: WebPaymentOption) => {
        method.textContent = 'お支払い方法：' + option.method;
        transfer.replaceChildren();
        transfer.hidden = !option.transferDetails;
        if (option.transferDetails) transfer.append(make('h3', '', 'お振込先'), webFacts(option.transferDetails));
      };
      for (const [index, option] of options.entries()) {
        const choice = button(option.label, 'phone-web-payment-choice');
        choice.dataset.paymentOption = String(index);
        choice.setAttribute('aria-pressed', String(index === 0));
        choice.addEventListener('click', () => {
          for (const item of paymentChoices.querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === choice));
          applyPayment(option);
        });
        paymentChoices.append(choice);
      }
      applyPayment(options[0] ?? { label: '', method: quote.paymentMethod ?? '', transferDetails: quote.transferDetails });
      panel.replaceChildren(description, ...(options.length > 1 ? [paymentChoices] : []),
        ...(quote.paymentMethod || options.length ? [method] : []),
        ...(options.some(option => option.transferDetails) || quote.transferDetails ? [transfer] : []),
        simulation, confirm, cancel);
      cancel.focus({ preventScroll: true });
    });
    panel.replaceChildren(order);
  };
  // Receiving an order email can synchronously rebuild the phone UI.
  // Derive completion from the confirmed purchase, not the replaced DOM.
  if (quote.ordered) panel.append(make('p', 'phone-web-order-complete', '注文完了'));
  else showStart();
  root.append(message, panel);
  return root;
}
