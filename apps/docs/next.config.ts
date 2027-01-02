import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  staticPageGenerationTimeout: 300,
  images: { qualities: [75, 90] },
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Over the WebSocket, dev navigations hang on "Rendering..." once a tab loses the connection.
    reactDebugChannel: false,
  },
  turbopack: { rules: { "*": { condition: { query: "?raw" }, type: "text" } } },
  serverExternalPackages: ["@tailwindcss/node", "@tailwindcss/oxide", "lightningcss"],
  async headers() {
    return [{ source: "/frame/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] }];
  },
  async rewrites() {
    return [{ source: "/:path*.md", destination: "/llms.md/:path*" }];
  },
  async redirects() {
    return [
      { source: "/docs", destination: "/guides/introduction", permanent: true },
      { source: "/docs/:path*", destination: "/:path*", permanent: true },
      { source: "/guides/theming", destination: "/guides/customization", permanent: true },
      { source: "/resources/unsplash-editor", destination: "/resources/avatars", permanent: true },
      { source: "/examples/:page(login|sign-up|forgot-password|reset-password|two-factor)", destination: "/examples/auth/:page", permanent: true },
      { source: "/examples/verify-email", destination: "/examples/auth/email-verification", permanent: true },
      { source: "/examples/confirm-password", destination: "/examples/auth/login", permanent: true },
      { source: "/examples/ai/chat", destination: "/examples/chat/ai-chat", permanent: true },
      { source: "/examples/docs/:path*", destination: "/examples/content/:path*", permanent: true },
      { source: "/examples/cards/:path*", destination: "/components/card", permanent: true },
      { source: "/examples/dialogs/:path*", destination: "/components/dialog", permanent: true },
      { source: "/examples/dropdowns/:path*", destination: "/components/dropdown", permanent: true },
      { source: "/examples/tables/:path*", destination: "/components/table", permanent: true },
    ];
  },
};

export default nextConfig;
