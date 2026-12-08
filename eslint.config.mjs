// Règles de code : recommandations d'ESLint et de typescript-eslint (TypeScript strict), plus les interdits du SDK
// (pas d'innerHTML ni de stockage du navigateur : l'iframe de l'extension est isolée et sans stockage).
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['build/', 'dist/', 'node_modules/', 'docs/maquettes/'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: 'Construire le DOM avec el() : les textes passent par textContent.' },
        { property: 'outerHTML', message: 'Construire le DOM avec el().' },
        { property: 'focus', message: 'focaliser() de commun/dom.ts : pas de focus refusé dans l’iframe isolée.' },
        { object: 'window', property: 'localStorage', message: "Inaccessible dans l'iframe isolée : stockage du SDK." },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: "Inaccessible dans l'iframe isolée : stockage du SDK." },
        { name: 'sessionStorage', message: "Inaccessible dans l'iframe isolée." },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs', 'tests/**/*.mjs', '*.mjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        URL: 'readonly',
        structuredClone: 'readonly',
        TextEncoder: 'readonly',
      },
    },
  },
  {
    // essais Playwright : fonctions exécutées dans la page (evaluate, script de la page hôte)
    files: ['tests/navigateur/**/*.mjs'],
    languageOptions: { globals: { window: 'readonly', document: 'readonly' } },
  },
);
