const expoConfig = require('eslint-config-expo/flat');
const { defineConfig } = require('eslint/config');
const globals = require('globals');

module.exports = defineConfig([
  { ignores: ['dist/**', 'node_modules/**'] },
  expoConfig,
  {
    files: ['**/*.js'],
    rules: {
      'no-console': 'error',
    },
  },
  {
    // The AI server runs in Node and writes its own logs.
    files: ['server/**/*.js'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-console': 'off' },
  },
  {
    files: ['__tests__/**/*.js'],
    languageOptions: { globals: { ...globals.jest, ...globals.node } },
  },
]);
