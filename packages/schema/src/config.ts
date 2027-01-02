import { z } from "zod";
import { siteHrefSchema, socialUrlSchema, webUrlSchema } from "./links";
import {
  FONT_CHOICES,
  RADIUS_CHOICES,
  MODE_CHOICES,
  PAPER_CHOICES,
  TYPESCALE_CHOICES,
  MOTION_CHOICES,
  HEX_RE,
} from "./theme";

/**
 * @tzohar/schema — the SHARED contract for a Tzohar Sites build's identity config.
 *
 * This package is the single source of truth, consumed three ways:
 *   1. the engine validates `site.values.json` against `configSchema` at load,
 *   2. Tzohar Studio generates its editor forms from it (Phase 2),
 *   3. Studio's serializer validates before committing the JSON artifact.
 *
 * It is a LEAF: it imports nothing from the engine. The engine's types
 * (`src/config/site.ts`) are re-exported FROM here, so there is one definition.
 */

export const KINDS = ["person", "musician", "creator", "business"] as const;
export const THEMES = ["default", "violet", "emerald", "sunset", "rose", "slate"] as const;
export const LOCALES = ["en", "ko", "zh", "fr", "ja"] as const;
export const MODULES = [
  "music",
  "label",
  "ai",
  "influencer",
  "tour",
  "gallery",
  "vault",
  "merch",
  "membership",
  "press",
  "links",
  "research",
  "innovation",
  "engagements",
  "biography",
  "pages",
  "posts",
  "crm",
] as const;

export const kindSchema = z.enum(KINDS);
export const themeSchema = z.enum(THEMES);
export const localeSchema = z.enum(LOCALES);
export const moduleSchema = z.enum(MODULES);

const hex = z.string().regex(HEX_RE, "Use a 6-digit hex color like #6E48E5");

/**
 * Optional appearance overrides — the "real customization" layer on top of the
 * named `theme` preset. All fields optional so a preset-only site is unchanged.
 * The engine + Studio preview both interpret this via `@tzohar/schema`'s theme
 * module (single source of truth for colors/fonts/shape).
 */
export const appearanceSchema = z.object({
  /** Custom primary accent (overrides the preset's). */
  accent: hex.optional(),
  /** Custom secondary accent (falls back to the preset's secondary). */
  accentSecondary: hex.optional(),
  /** Curated font pairing. */
  font: z.enum(FONT_CHOICES).optional(),
  /** Neutral palette ("paper"): surfaces + ink. `tinted` derives from the accent. */
  paper: z.enum(PAPER_CHOICES).optional(),
  /** How loud the display type is sitewide. */
  typeScale: z.enum(TYPESCALE_CHOICES).optional(),
  /** The site's signature motion vocabulary (scroll reveals + hero entrance). */
  motion: z.enum(MOTION_CHOICES).optional(),
  /** Corner radius scale. */
  radius: z.enum(RADIUS_CHOICES).optional(),
  /** Default color mode for visitors. Absent means light; `system` follows the OS and has to be chosen. */
  mode: z.enum(MODE_CHOICES).optional(),
  /**
   * Offer visitors a light/dark switch, remembering their choice.
   *
   * Decouples "what the toggle does" from "what the default is": with `mode`
   * pinned to `dark` or `light`, `toggle: true` makes that pinned value the
   * FIRST-VISIT default while still showing the switch and honouring a stored
   * choice. `mode: "system"` already implies a toggle, so this is only
   * meaningful alongside a pinned mode. Default (absent/false) keeps a pinned
   * mode locked, exactly as before.
   */
  toggle: z.boolean().optional(),
});

// ── Layout — structural variation, not just color/type ─────────────────────
export const HERO_CHOICES = ["photo", "split", "type", "portrait"] as const;
export const SECTION_STYLE_CHOICES = ["cards", "editorial"] as const;
export const HERO_TONE_CHOICES = ["auto", "dark"] as const;

/**
 * Per-site layout selections. `hero` picks the home hero's art direction;
 * `sections` picks how the home's role panels + stats render (soft cards vs
 * hairline editorial rows). `heroTone` art-directs page/home heroes onto a
 * DARK band while the rest of the page keeps the site's (typically light) mode
 * — the "dark hero, light body" editorial look — via the `.section-invert`
 * scope in the engine (globals.css). "auto" (default) = heroes follow the
 * global mode. All optional — defaults preserve the classic look.
 */
export const layoutSchema = z.object({
  hero: z.enum(HERO_CHOICES).optional(),
  sections: z.enum(SECTION_STYLE_CHOICES).optional(),
  heroTone: z.enum(HERO_TONE_CHOICES).optional(),
  /**
   * Core nav entries to leave out of the menus, by key — `"home"`, `"about"`,
   * or any module key in the engine's nav IA (`src/config/navigation.ts`), and
   * leaf keys as well as top-level ones.
   *
   * A site built entirely from composed pages otherwise gets a bar it never
   * asked for: Home, every page, then About and Biography — and Home is a tab
   * spent repeating the wordmark beside it. Composed pages already choose
   * whether they take a tab (`nav.inBar`); this is the same choice for the
   * entries the engine ships. Unknown keys are ignored, so a key that moves
   * loses its effect rather than breaking the build.
   */
  navHide: z.array(z.string().min(1)).optional(),
  /**
   * Drop the footer's categorised sitemap, leaving the brand row, the
   * newsletter and the credit line.
   *
   * On a site whose whole IA is three tabs plus About and Contact, that grid
   * repeats the header a second time twenty pixels below it, and reads as
   * filler rather than as navigation. Sites with a deep IA keep it, which is
   * why it stays on by default.
   */
  footerSitemap: z.boolean().optional(),
  /**
   * Drop the footer's newsletter sign-up (engine 2.8.17). A one-page Starter
   * site with no mailing list otherwise shows a form that has nowhere to send.
   * On by default.
   */
  footerNewsletter: z.boolean().optional(),
});

// ── Contact — which inquiry forms this site offers ─────────────────────────
export const INQUIRY_CHOICES = [
  "booking",
  "speaking",
  "press",
  "collaborations",
  "research",
  "labelSubmissions",
  "general",
] as const;

/**
 * The contact page's tab strip. This used to be a `const tabKeys` in the
 * component, which meant serving an academic client involved editing the
 * engine — a musician needs Booking + Demo submissions, a researcher needs
 * Speaking + Research collaboration, and both were being got by forking.
 * The engine ships every form; config chooses which appear and in what order.
 */
export const contactSchema = z.object({
  inquiries: z.array(z.enum(INQUIRY_CHOICES)).min(1).optional(),
});

// ── CTA — the one button in the header ─────────────────────────────────────
/**
 * The header's call to action. Absent, the header keeps its Contact button and
 * nothing changes.
 *
 * Set it and the arrangement flips: Contact becomes a plain link and this
 * becomes the only filled control in the bar. That is the point — Contact is a
 * destination, whereas the thing a site is actually asking for is usually
 * narrower ("Partner with us", "Book the band", "Request a demo"), and a pill
 * reading "Contact" spends the bar's only emphasis on the weaker of the two.
 *
 * `label` is literal copy, like a composed page's nav label, NOT an i18n key:
 * `messages/<locale>.json` is client-owned and next-intl throws on a missing
 * key, so a new key here would break every existing build until its messages
 * file was edited. A multi-locale site that needs this translated should leave
 * it unset and use the localised Contact button.
 *
 * `href` may carry a hash (`/contact#research`), which is how it lands on one
 * of the contact page's inquiry tabs rather than on the generic form.
 */
export const ctaSchema = z.object({
  label: z.string().min(1),
  href: siteHrefSchema,
});

// ── Person — the schema.org facts behind the JSON-LD ───────────────────────
/**
 * Rich schema.org Person/Organization facts. These were hardcoded per client in
 * `src/lib/structured-data.ts`, which is the single worst place for them: it is
 * engine code, so every build carried the previous client's biography until
 * somebody remembered to rewrite it. Everything here is optional — a site that
 * sets none still emits a valid Person built from `name`/`description`/socials.
 */
export const personSchema = z.object({
  givenName: z.string().optional(),
  familyName: z.string().optional(),
  /** ISO date, e.g. "2001-11-29". */
  birthDate: z.string().optional(),
  birthPlace: z
    .object({ name: z.string(), locality: z.string().optional(), country: z.string().optional() })
    .optional(),
  /** Short caption for the primary image in JSON-LD. */
  imageCaption: z.string().optional(),
  /** A longer schema.org-only description; falls back to `site.description`. */
  description: z.string().optional(),
  jobTitles: z.array(z.string()).optional(),
  occupations: z
    .array(z.object({ name: z.string(), location: z.string().optional(), description: z.string().optional() }))
    .optional(),
  worksFor: z
    .array(z.object({ name: z.string(), url: webUrlSchema.optional(), description: z.string().optional() }))
    .optional(),
  alumniOf: z.array(z.object({ name: z.string(), url: webUrlSchema.optional() })).optional(),
  credentials: z
    .array(
      z.object({
        name: z.string(),
        category: z.string().optional(),
        level: z.string().optional(),
        institution: z.string().optional(),
      }),
    )
    .optional(),
  awards: z.array(z.string()).optional(),
  memberOf: z
    .array(z.object({ name: z.string(), description: z.string().optional(), roleName: z.string().optional() }))
    .optional(),
  knowsAbout: z.array(z.string()).optional(),
  knowsLanguage: z.array(z.string()).optional(),
  /** Notable events (schema.org performerIn). */
  events: z
    .array(z.object({ name: z.string(), startDate: z.string().optional(), location: z.string().optional() }))
    .optional(),
});

// ── CRM — the client-facing CMS this site serves at /admin ─────────────────
/**
 * The client's own content surface. Off by default: it is a real login on a
 * public host, so it must be an explicit decision rather than something every
 * generated site silently exposes. Credentials never live here — they are
 * environment variables on the deployment (see docs/crm.md); this only decides
 * whether the routes exist and what they can reach.
 */
export const crmSchema = z.object({
  /** Extra `public/` directories to expose in the media library, beyond uploads. */
  mediaDirs: z
    .array(z.object({ dir: z.string().min(1), label: z.string().min(1), note: z.string().optional() }))
    .optional(),
  /** Shown on the CRM dashboard — who to contact when something needs a developer. */
  supportEmail: z.email().optional(),
});

// ── Legal — who runs the site, for the privacy notice ─────────────────────
/**
 * The site's operator: the client, not the studio that built it (24 Nov 2026). The privacy
 * notice at /privacy names this operator as the one responsible for visitors' data, and names
 * Ebenworks Systems (Private) Limited as the company that builds and hosts the site for them,
 * or, with `hosting: "client"`, as the company that built a site now in the client's own account.
 * Every field is optional so a site that sets none still gets a correct notice.
 */
export const legalSchema = z.object({
  /** The person or business that runs the site. Defaults to `legalName`, then `name`. */
  operator: z.string().trim().min(1).optional(),
  /** Where the operator is established, e.g. "Zimbabwe". Printed after the operator's name. */
  country: z.string().trim().min(1).optional(),
  /** Where privacy requests go. Defaults to the site's contact `email`. */
  privacyEmail: z.email().optional(),
  /** "client" for a site that runs in the client's own hosting account, so the notice never says we host it. */
  hosting: z.enum(["client"]).optional(),
});

// ── Posts — where the post index lives ─────────────────────────────────────
/** A path on the site: lowercase words joined by hyphens, one or more segments, e.g. "/journal". */
const SITE_PATH_RE = /^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;

/**
 * The posts module's index. By default the engine serves it at /posts. A site whose writing has
 * its own composed page (a "Journal" page with a postList block) names that page here: a post's
 * back link and every "All posts" link go to it, and /posts redirects there (308) so an old link
 * still lands. Post pages themselves stay at /posts/<slug>.
 */
export const postsSettingsSchema = z.object({
  /** The index page's path. Default "/posts". */
  indexPath: z.string().regex(SITE_PATH_RE, 'Use a path on this site, e.g. "/journal"').optional(),
  /** What the index is called, e.g. "Journal". Used for the back link on a post. Literal text. */
  indexLabel: z.string().trim().min(1).optional(),
});

export const socialLinkSchema = z.object({
  name: z.string().min(1),
  url: socialUrlSchema,
  /** key into the social icon map (src/components/ui/SocialIcons) */
  icon: z.string().min(1),
});

/** The identity values for one site — mirrors `SiteConfig` exactly. */
export const configSchema = z.object({
  /** Public brand name — shown across the site and in page titles. */
  name: z.string().min(1),
  /** Full / legal name — schema.org + copyright. */
  legalName: z.string().optional(),
  /** Other names, handles, or scripts (schema.org alternateName). */
  alternateNames: z.array(z.string()).optional(),
  /** Primary identity — drives default schema @type and copy tone. */
  kind: kindSchema,
  /** Short tagline / motto. */
  tagline: z.string(),
  /** SEO + social description (~150–160 chars). */
  description: z.string(),
  /** Production origin, no trailing slash. e.g. "https://example.com". */
  url: webUrlSchema,
  /** Public contact email. */
  email: z.email(),
  /** Where they're based / from — footer + schema. */
  location: z.object({ based: z.string().optional(), from: z.string().optional() }).optional(),
  /** Geo meta for local SEO. `region` = ISO-3166-2 code. */
  geo: z.object({ region: z.string().optional(), placename: z.string().optional() }).optional(),
  /** Brand assets, as paths under /public. */
  brand: z.object({
    logoLight: z.string().min(1),
    logoDark: z.string().min(1),
    ogImage: z.string().min(1),
    /** Home hero image (photo/split/portrait heroes). Falls back per-hero. */
    heroImage: z.string().min(1).optional(),
    /**
     * Brighter plate for LIGHT mode on core-route photo heroes (contact, about…).
     *
     * Without one, those heroes force a dark band onto a light page — which is
     * how a light-theme site ended up opening its contact page on a near-black
     * slab. A dark studio portrait cannot be rescued by a white wash (lightening
     * a photo pushes it into the values ink occupies), so this names a genuinely
     * bright frame instead. Optional: a photo that already reads bright in both
     * modes needs no counterpart.
     */
    heroImageLight: z.string().min(1).optional(),
    /** Focal point of the hero image in percent (0–100), for art-directed crops. */
    heroFocal: z
      .object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) })
      .optional(),
    /**
     * The site's icon: an absolute https address of a square picture, at least 512 px a side.
     * When set, the browser tab icon, the home-screen icon and the web app manifest use it (a
     * Cloudinary address is cut to each size by the image service). When unset, the site keeps
     * the icon files in its own `public/` folder.
     */
    icon: z.url({ protocol: /^https$/, error: "Use a picture address starting with https://" }).optional(),
  }),
  /** Accent color preset (see globals.css THEME PRESETS). Defaults to "default". */
  theme: themeSchema.optional(),
  /** Fine-grained appearance overrides (accent, font, paper, type scale, motion, radius, mode). */
  appearance: appearanceSchema.optional(),
  /** Structural layout selections (home hero art direction, section style). */
  layout: layoutSchema.optional(),
  /** Languages this site ships. */
  locales: z.object({ default: localeSchema, enabled: z.array(localeSchema).min(1) }),
  /** SEO. `titleDefault` is the homepage <title>; other pages use the template. */
  seo: z.object({
    titleDefault: z.string(),
    keywords: z.array(z.string()).optional(),
    /**
     * Whether search engines may list the site. Default true. `false` keeps a live site out of
     * search (a noindex, nofollow robots tag, an X-Robots-Tag header and no sitemap in robots.txt)
     * while its contact form and sign-ups stay open. A preview build (TZOHAR_PREVIEW=1) is always
     * kept out of search, whatever this says.
     */
    index: z.boolean().optional(),
  }),
  /** @handle for X/Twitter cards (include the @). */
  twitter: z.string().optional(),
  /** Social links — also feed schema.org sameAs. */
  socials: z.array(socialLinkSchema),
  /** Extra schema.org sameAs profile URLs beyond `socials` (SEO only). */
  sameAs: z.array(webUrlSchema).optional(),
  /** Sections switched on for this site. */
  modules: z.array(moduleSchema),
  /** Which inquiry forms the contact page offers. */
  contact: contactSchema.optional(),
  /** The header's call to action. Omit to keep the Contact button. */
  cta: ctaSchema.optional(),
  /** schema.org Person/Organization facts (JSON-LD). */
  person: personSchema.optional(),
  /** The client-facing CMS at /admin (also needs the `crm` module enabled). */
  crm: crmSchema.optional(),
  /** Who runs the site, as the privacy notice names them. */
  legal: legalSchema.optional(),
  /** Where the posts module's index lives. */
  posts: postsSettingsSchema.optional(),
});

// ── Canonical types — the engine re-exports these from src/config/site.ts ──
export type SiteConfig = z.infer<typeof configSchema>;
export type SiteModule = z.infer<typeof moduleSchema>;
export type ThemePreset = z.infer<typeof themeSchema>;
export type Locale = z.infer<typeof localeSchema>;
export type SiteKind = z.infer<typeof kindSchema>;
export type SocialLink = z.infer<typeof socialLinkSchema>;
export type Appearance = z.infer<typeof appearanceSchema>;
export type SiteContact = z.infer<typeof contactSchema>;
export type SiteCta = z.infer<typeof ctaSchema>;
export type SitePerson = z.infer<typeof personSchema>;
export type SiteCrm = z.infer<typeof crmSchema>;
export type SiteLegal = z.infer<typeof legalSchema>;
export type SitePostsSettings = z.infer<typeof postsSettingsSchema>;
export type InquiryChoice = (typeof INQUIRY_CHOICES)[number];
export type SiteLayout = z.infer<typeof layoutSchema>;
export type HeroChoice = (typeof HERO_CHOICES)[number];
export type SectionStyleChoice = (typeof SECTION_STYLE_CHOICES)[number];
