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
];
