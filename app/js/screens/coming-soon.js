// Placeholder sheet for forms that arrive in later build steps.
import { openSheet } from '../ui/sheet.js';
import { emptyState } from '../ui/components.js';

export function comingSoonSheet(title, step) {
  openSheet({
    title,
    canSave: false,
    body: emptyState({ title: 'Coming soon', text: `This form arrives in build step ${step}.` }),
  });
}
