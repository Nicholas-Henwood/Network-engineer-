// ESLint flat config. Layer boundaries from docs/PLAN.md section 2.1 are enforced here.
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

const RENDERING = ['react', 'react-dom', 'react-dom/*', 'three', 'three/*', '@react-three/*'];
const BROWSER_STATE = ['zustand', 'zustand/*', 'idb-keyval'];

/** Strict, type-aware rules for the pure layers. */
const pureLayers = ['src/engine/**/*.ts', 'src/curriculum/**/*.ts', 'src/save/**/*.ts'];

export default tseslint.config(
  {
    ignores: [
      'dist',
      'android',
      'dist-e2e',
      'coverage',
      'test-results',
      'playwright-report',
      'node_modules',
      'public',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked.map((c) => ({ ...c, files: ['**/*.{ts,tsx}'] })),
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: { ...globals.browser },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } },
      ],
    },
  },
  ...tseslint.configs.strictTypeChecked.map((c) => ({ ...c, files: pureLayers })),
  {
    files: pureLayers,
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-non-null-assertion': 'error',
      // Engine state is JSON-safe records keyed by id, so deleting by key is normal.
      '@typescript-eslint/no-dynamic-delete': 'off',
    },
  },
  // Engine: no npm packages, nothing outside src/engine.
  {
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?![.]{1,2}/)',
              message: 'The engine has no dependencies: relative imports only.',
            },
            {
              group: [
                '**/game/**',
                '**/world/**',
                '**/ui/**',
                '**/save/**',
                '**/curriculum/**',
                '**/content/**',
                '**/i18n/**',
              ],
              message: 'The engine may not import outside src/engine.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'localStorage',
        'setTimeout',
        'setInterval',
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded PRNG in core/prng.ts.' },
        { object: 'Date', property: 'now', message: 'Use the virtual clock.' },
      ],
    },
  },
  // Curriculum, save and content: no rendering code.
  {
    files: ['src/curriculum/**/*.ts', 'src/save/**/*.ts', 'content/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: RENDERING, message: 'No rendering code in this layer.' },
            {
              group: ['**/world/**', '**/ui/**', '**/game/**'],
              message: 'This layer may not import the game, world or UI.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/curriculum/**/*.ts', 'content/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [...RENDERING, ...BROWSER_STATE],
              message: 'No rendering or browser state in this layer.',
            },
            {
              group: ['**/world/**', '**/ui/**', '**/game/**', '**/save/**'],
              message: 'This layer may not import the game, save, world or UI.',
            },
          ],
        },
      ],
    },
  },
  // Game layer: no rendering.
  {
    files: ['src/game/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: RENDERING, message: 'The game layer has no rendering code.' },
            {
              group: ['**/world/**', '**/ui/**'],
              message: 'The game layer may not import the world or UI.',
            },
          ],
        },
      ],
    },
  },
  // React code.
  {
    files: ['src/**/*.tsx'],
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  // Node-side files.
  {
    files: [
      'scripts/**/*.ts',
      'build/**/*.ts',
      'tests/**/*.{ts,mjs}',
      '*.config.{ts,js}',
      'eslint.config.js',
    ],
    languageOptions: { globals: { ...globals.node } },
  },
  // Tests may use non-null assertions for brevity, and may import vitest.
  {
    files: ['**/*.test.ts', 'tests/**/*.ts'],
    rules: {
      'no-restricted-imports': 'off',
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
    },
  },
  {
    files: ['**/*.js'],
    ...tseslint.configs.disableTypeChecked,
  },
);
