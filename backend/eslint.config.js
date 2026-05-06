import security from "eslint-plugin-security";

export default [
  {
    files: ["src/**/*.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
    },
    plugins: {
      security,
    },
    rules: {
      ...(security.configs.recommended?.rules ?? {}),
    },
  },
];
