// @ts-check
import { defineConfig, envField, fontProviders } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import { loadEnv } from "vite";

const env = loadEnv(process.env.NODE_ENV ?? "production", process.cwd(), "");
const DEFAULT_CONTACT_API = "https://trivista-labs-api.onrender.com";
const contactApiOrigin = new URL(env.PUBLIC_CONTACT_API_URL || DEFAULT_CONTACT_API).origin;
// Where Google Analytics loads from and sends to, per Google's guide to content security policies.
const GOOGLE_ANALYTICS_HOSTS = "https://*.google-analytics.com https://*.googletagmanager.com";

/**
 * Vite wraps every dynamic import in a helper that preloads the styles and chunks it needs. Ours
 * need none (their lists are always empty), so the helper is 600 bytes of the home page's 10 KB
 * script budget that does nothing: this keeps the import alone. If a dynamically imported script
 * ever brings its own CSS, remove this plugin, or that CSS will not load.
 */
const plainDynamicImports = {
  name: "plain-dynamic-imports",
  enforce: /** @type {const} */ ("post"),
  /** @param {string} _code @param {string} id */
  transform(_code, id) {
    return id.includes("vite/preload-helper") ? "export const __vitePreload = (load) => load();" : undefined;
  },
};

export default defineConfig({
  site: "https://trivistalabs.io",
  trailingSlash: "always",
  // Pages that moved after launch. The old address still works, and sends people to the new one.
  redirects: {
    "/work/the-beauty-room/": "/work/salon-booking-system/",
  },
  // Keep HTML whitespace rules. Astro 7 defaults to JSX rules, which join inline words.
  compressHTML: true,
  integrations: [
    react(),
    sitemap({ filter: (page) => !page.includes("/404") }),
  ],
  env: {
    schema: {
      PUBLIC_CONTACT_API_URL: envField.string({
        context: "client",
        access: "public",
        default: DEFAULT_CONTACT_API,
        url: true,
      }),
      // Show draft work entries in a build, for founder review. Always on in `astro dev`.
      PUBLIC_SHOW_DRAFTS: envField.boolean({ context: "client", access: "public", default: false }),
    },
  },
  vite: { plugins: [plainDynamicImports] },
  image: {
    layout: "constrained",
    responsiveStyles: true,
  },
  // Shiki writes inline styles, which the content security policy blocks. Prism uses classes.
  markdown: {
    syntaxHighlight: "prism",
  },
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: "Schibsted Grotesk",
      cssVariable: "--font-schibsted",
      weights: [400, 500, 600],
      styles: ["normal"],
      subsets: ["latin"],
      fallbacks: ["Helvetica Neue", "Arial", "sans-serif"],
    },
    {
      provider: fontProviders.fontsource(),
      name: "JetBrains Mono",
      cssVariable: "--font-jetbrains",
      weights: [400, 500],
      styles: ["normal"],
      subsets: ["latin"],
      fallbacks: ["ui-monospace", "Menlo", "Consolas", "monospace"],
    },
  ],
  security: {
    // Astro adds script-src and style-src with hashes for everything it renders.
    csp: {
      directives: [
        "default-src 'self'",
        // Google Analytics sends its measurements as requests and image pings to these hosts.
        // The footer's DMCA.com badge must load from DMCA's servers for DMCA to verify the site.
        `img-src 'self' data: ${GOOGLE_ANALYTICS_HOSTS} https://images.dmca.com`,
        "font-src 'self'",
        `connect-src 'self' ${contactApiOrigin} ${GOOGLE_ANALYTICS_HOSTS} https://*.analytics.google.com`,
        "form-action 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "upgrade-insecure-requests",
      ],
      // Our own scripts stay hashed; the only outside script is Google's tag.
      scriptDirective: {
        resources: ["'self'", "https://*.googletagmanager.com"],
      },
    },
  },
});
