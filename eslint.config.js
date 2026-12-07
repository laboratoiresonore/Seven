// ESLint flat config for Seven-weaver
import pkg from "@electron-toolkit/eslint-config"
const { rules } = pkg
import parser from "@typescript-eslint/parser"
import plugin from "@typescript-eslint/eslint-plugin"
import globals from "globals"

/** @type {import('eslint').Linter.FlatConfig[]} */
const config = [
  {
    ignores: [
      "**/node_modules/**",
      "**/.worktrees/**",
      "**/out/**",
      "**/dist/**",
      "**/build/**",
      "weaverCare.ts",
      "weaverCare.test.ts",
      "eval/judge_eval.ts"
    ]
  },
  {
    files: ["src/engine/safety/**/*.ts", "src/engine/safety/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      parser: parser,
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      "@typescript-eslint": plugin,
    },
    rules: {
      ...rules,
      ...plugin.configs.recommended.rules,
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-debugger": "error",
    },
  },
]

export default config
