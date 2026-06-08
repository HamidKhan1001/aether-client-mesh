/** @type {import('eslint').Linter.Config} */
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 2020,
    sourceType: 'module',
    project: './tsconfig.json',
  },
  plugins: ['@typescript-eslint'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:@typescript-eslint/recommended-requiring-type-checking',
  ],
  rules: {
    // Enforce explicit return types on functions for clarity.
    '@typescript-eslint/explicit-function-return-type': [
      'warn',
      { allowExpressions: true, allowTypedFunctionExpressions: true },
    ],
    // Disallow 'any' in production code.
    '@typescript-eslint/no-explicit-any': 'error',
    // Require nullish coalescing over logical OR for nullable defaults.
    '@typescript-eslint/prefer-nullish-coalescing': 'warn',
    // Prefer optional chaining.
    '@typescript-eslint/prefer-optional-chain': 'warn',
    // No unused variables except those prefixed with _.
    '@typescript-eslint/no-unused-vars': [
      'error',
      { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
    ],
    // Require Promise-returning functions to be awaited or handled.
    '@typescript-eslint/no-floating-promises': 'error',
    // Enforce consistent type assertion style.
    '@typescript-eslint/consistent-type-assertions': [
      'error',
      { assertionStyle: 'as' },
    ],
    // Enforce type-only imports to keep bundles clean.
    '@typescript-eslint/consistent-type-imports': [
      'error',
      { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
    ],
  },
  overrides: [
    {
      files: ['tests/**/*.ts'],
      rules: {
        // Allow non-null assertions and any in test files.
        '@typescript-eslint/no-explicit-any': 'off',
        '@typescript-eslint/no-non-null-assertion': 'off',
        '@typescript-eslint/no-unsafe-assignment': 'off',
        '@typescript-eslint/no-unsafe-member-access': 'off',
        '@typescript-eslint/no-unsafe-call': 'off',
        '@typescript-eslint/no-unsafe-argument': 'off',
      },
    },
  ],
  ignorePatterns: ['dist/', 'node_modules/', 'jest.config.js', '.eslintrc.js'],
};
