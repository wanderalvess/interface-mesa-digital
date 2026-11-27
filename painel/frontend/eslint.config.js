import globals from "globals";
import tseslint from "typescript-eslint";

export default [
  { ignores: ["src/api/gerado/**", "dist/**"] },
  // Front novo (TypeScript)
  ...tseslint.configs.recommended.map((c) => ({ ...c, files: ["src/**/*.{ts,tsx}", "vite.config.ts"] })),
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "off",
      eqeqeq: ["error", "always"],
    },
  },
  // Front antigo (app.js, JS puro) — só enquanto ele existir. Roda com `npm run lint:legado`.
  {
    files: ["web/app.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "script", globals: { ...globals.browser } },
    rules: {
      "no-undef": "error",
      "no-redeclare": "error",
      "no-dupe-keys": "error",
      "no-unreachable": "error",
      "no-const-assign": "error",
      "no-use-before-define": ["warn", { functions: false, variables: true }],
      "no-unused-vars": ["warn", { args: "none" }],
    },
  },
];
