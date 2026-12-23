import { generatedSidebar } from './sidebar.generated.mjs';

export const sidebar = [
  {
    label: 'Start here',
    items: [
      { label: 'Welcome', slug: '' },
      { label: 'Quickstart', slug: 'quickstart' },
    ],
  },
  ...generatedSidebar,
];
