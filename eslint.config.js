import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', '_imported_repo/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
