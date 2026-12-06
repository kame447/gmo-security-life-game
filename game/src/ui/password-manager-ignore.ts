const fieldSelector = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const ignoreAttribute = 'data-1p-ignore';

function ignoreField(element: Element): void {
  element.setAttribute(ignoreAttribute, '');
}

function ignoreFields(root: Element): void {
  if (root.matches(fieldSelector)) ignoreField(root);
  root.querySelectorAll(fieldSelector).forEach(ignoreField);
}

// Game credentials are fictional. Keep real password-manager suggestions out
// of every screen, including fields created dynamically after the game starts.
export function installPasswordManagerIgnore(root: HTMLElement): () => void {
  ignoreField(root);
  ignoreFields(root);

  const observer = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof Element) ignoreFields(node);
      }
    }
  });
  observer.observe(root, { childList: true, subtree: true });

  // Also mark a new field if a screen focuses it before the observer runs.
  const onFocus = (event: FocusEvent) => {
    if (event.target instanceof Element && event.target.matches(fieldSelector)) {
      ignoreField(event.target);
    }
  };
  root.addEventListener('focus', onFocus, true);
  return () => {
    observer.disconnect();
    root.removeEventListener('focus', onFocus, true);
  };
}

if (typeof document !== 'undefined' && document.body) {
  installPasswordManagerIgnore(document.body);
}
