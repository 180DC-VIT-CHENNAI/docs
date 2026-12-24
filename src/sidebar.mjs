import { generatedSidebar } from './sidebar.generated.mjs';

export const sidebar = [
  {
    label: 'Start here',
    items: [
      { label: 'Welcome', slug: '', attrs: { 'data-lucide': 'house' } },
      { label: 'Quickstart', slug: 'quickstart', attrs: { 'data-lucide': 'zap' } },
    ],
  },
  ...generatedSidebar,
];
