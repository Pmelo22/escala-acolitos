import nextVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "coverage/**",
      "node_modules/**",
      "public/sw.js",
    ],
  },
  ...nextVitals,
];

export default eslintConfig;
