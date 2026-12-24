import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { sidebar } from './src/sidebar.mjs';

export default defineConfig({
  // GitHub Pages project site: https://180dc-vit-chennai.github.io/docs/
  // For a custom domain, set site to that domain and base to '/'.
  site: 'https://180dc-vit-chennai.github.io',
  base: '/docs',
  integrations: [
    starlight({
      title: '180DC VIT Chennai',
      description: 'Documentation hub for 180 Degrees Consulting, VIT Chennai — guides, playbooks, and project references for every 180DC repo.',
      logo: {
        light: './src/assets/official-logo.png',
        dark: './src/assets/official-logo.png',
        replacesTitle: false,
      },
      favicon: '/favicon.png',
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/180DC-VIT-CHENNAI' },
      ],
      customCss: ['./src/styles/custom.css'],
      sidebar,
      components: {
        Hero: './src/components/Hero.astro',
        Footer: './src/components/Footer.astro',
        Sidebar: './src/components/Sidebar.astro',
      },
      head: [
        { tag: 'meta', attrs: { name: 'theme-color', content: '#8DC63F' } },
        { tag: 'link', attrs: { rel: 'preconnect', href: 'https://fonts.googleapis.com' } },
        { tag: 'link', attrs: { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: true } },
        {
          tag: 'link',
          attrs: {
            rel: 'stylesheet',
            href: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,200..800;1,200..800&family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500;700&display=swap',
          },
        },
      ],
      lastUpdated: true,
      tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
      expressiveCode: {
        themes: ['github-dark', 'github-light'],
      },
    }),
  ],
});
