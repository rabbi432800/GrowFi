import type { Language } from '../i18n/messages';
import { budgetNameKey, readBudget } from './budget';
import type { BudgetPlan } from './budget';

const defaults = {
  food: { en: 'Food', bn: 'খাবার', de: 'Essen' },
  groceries: { en: 'Groceries', bn: 'বাজার', de: 'Lebensmittel' },
  transport: { en: 'Transport', bn: 'যাতায়াত', de: 'Transport' },
  rent: { en: 'Rent', bn: 'বাসা ভাড়া', de: 'Miete' },
  utilities: { en: 'Utility bills', bn: 'বিদ্যুৎ, গ্যাস ও পানি', de: 'Nebenkosten' },
  phone: { en: 'Mobile & Internet', bn: 'মোবাইল ও ইন্টারনেট', de: 'Mobilfunk & Internet' },
  health: { en: 'Healthcare', bn: 'চিকিৎসা', de: 'Gesundheit' },
  education: { en: 'Education', bn: 'শিক্ষা', de: 'Bildung' },
  shopping: { en: 'Shopping', bn: 'কেনাকাটা', de: 'Einkäufe' },
  entertainment: { en: 'Entertainment', bn: 'বিনোদন', de: 'Freizeit' },
};

const presets = Object.entries(defaults).map(([key, labels]) => ({
  id: `default-${key}`, labels, names: Object.values(labels).map(budgetNameKey),
}));

export function expenseBudget(stored: BudgetPlan | undefined, language: Language) {
  const plan = readBudget(stored);
  const names = new Set(plan.categories.map(({ name }) => budgetNameKey(name)));
  for (const { id, labels, names: aliases } of presets) {
    const index = plan.categories.findIndex((item) => item.id === id);
    const name = labels[language];
    if (index >= 0) {
      const item = plan.categories[index];
      if (aliases.includes(budgetNameKey(item.name)) && !names.has(budgetNameKey(name))) {
        plan.categories[index] = { ...item, name };
      }
    } else if (!plan.defaultsApplied && !aliases.some((alias) => names.has(alias))) {
      plan.categories.push({ id, name, limit: 0 });
    }
  }
  return { ...plan, defaultsApplied: true };
}
