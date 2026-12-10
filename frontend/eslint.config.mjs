import nextPlugin from 'eslint-config-next';

const config = [
  ...nextPlugin,
  {
    ignores: ['.next/**', 'node_modules/**'],
  },
  {
    rules: {
      // This rule flags the common "fetch on mount, then setLoading(false)"
      // pattern used throughout the auth/dashboard data loading in this app.
      // That pattern is intentional here (no React Compiler / Suspense data
      // fetching in scope for this project), so we relax it to a warning.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
];

export default config;
