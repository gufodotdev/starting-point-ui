export type PackageManager = "pnpm" | "npm" | "yarn" | "bun";

export type Commands = Record<PackageManager, string>;

const RULES: [RegExp, Omit<Commands, "npm">][] = [
  [/^npm install/, { pnpm: "pnpm add", yarn: "yarn add", bun: "bun add" }],
  [/^npx create-/, { pnpm: "pnpm create ", yarn: "yarn create ", bun: "bunx --bun create-" }],
  [/^npm create/, { pnpm: "pnpm create", yarn: "yarn create", bun: "bun create" }],
  [/^npx/, { pnpm: "pnpm dlx", yarn: "yarn dlx", bun: "bunx --bun" }],
  [/^npm run/, { pnpm: "pnpm", yarn: "yarn", bun: "bun" }],
];

export function commandVariants(code: string): Commands | null {
  const npm = code.trim();
  if (npm.includes("\n")) return null;
  for (const [pattern, others] of RULES) {
    if (pattern.test(npm)) {
      return {
        pnpm: npm.replace(pattern, others.pnpm),
        npm,
        yarn: npm.replace(pattern, others.yarn),
        bun: npm.replace(pattern, others.bun),
      };
    }
  }
  return null;
}
