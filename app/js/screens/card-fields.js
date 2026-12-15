// The card fields of the transaction and recurring sheets: "Paid with" (a card, or
// Not a card) for expenses, and "Card" (required) for a card payment. Only the one
// that fits the chosen category is shown; neither when there are no cards.
import { fieldRow, selectInput } from '../ui/components.js';

/**
 * cards: card accounts to offer (cardChoices); category: the category <select>;
 * kindOf(categoryId) -> kind; cardAccountId: the saved card (editing) or undefined
 * (adding); defaultCardId: what Paid with starts as when adding.
 * Returns { rows, sync(), value(), kind() }.
 */
export function cardFields({ cards, category, kindOf, cardAccountId, defaultCardId = null }) {
  const options = cards.map((c) => ({ value: c.id, label: c.name }));
  const adding = cardAccountId === undefined;
  const paidWith = selectInput([{ value: '', label: 'Not a card' }, ...options], {
    name: 'paidWith', value: (adding ? defaultCardId : cardAccountId) ?? '',
  });
  const card = selectInput(options, { name: 'card', value: (adding ? defaultCardId : cardAccountId) ?? options[0]?.value });
  const paidWithRow = fieldRow('Paid with', paidWith);
  const cardRow = fieldRow('Card', card);

  const kind = () => kindOf(category.value);
  const sync = () => {
    paidWithRow.hidden = !cards.length || kind() !== 'expense';
    cardRow.hidden = !cards.length || kind() !== 'transfer';
  };
  category.addEventListener('change', sync);
  sync();

  return {
    rows: [paidWithRow, cardRow],
    sync,
    kind,
    /** The card to save: null unless an expense with a card, or a card payment. */
    value() {
      if (kind() === 'expense') return paidWith.value || null;
      if (kind() === 'transfer') return card.value || null;
      return null;
    },
    focus() { (kind() === 'transfer' ? card : paidWith).focus(); },
  };
}
