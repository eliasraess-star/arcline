import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'vendor/', 'src/board/slim.js'] },
  js.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      curly: ['error', 'multi-line'],
      eqeqeq: ['error', 'smart'],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-var': 'error',
      'object-shorthand': 'error',
      'one-var': ['error', 'never'],
      'prefer-const': 'error',
      'prefer-template': 'error',
    },
  },
  {
    files: ['public/engine/*.js'],
    languageOptions: { sourceType: 'script', globals: globals.worker },
  },
  { files: ['src/app/sw.js'], languageOptions: { globals: globals.serviceworker } },
  {
    files: ['test/**/*.js', 'tools/**/*.js'],
    languageOptions: { globals: { Arcline: 'readonly' } },
  },
];
