import type { ProseItem } from './proseBlocks';

export interface NavLink {
  name: string;
  href: string;
}

export interface HeroStat {
  value: string;
  label: string;
}

export interface ProjectItem {
  id: number;
  title: string;
  description: string;
  image: string;
  tags: string[];
  link: string;
  timeframe: string;
  /**
   * The image is a flat field -- a product shot on a plain background rather
   * than a photograph. Those cards skip the gradient scrim, which exists only
   * to keep the timeframe pill legible over a busy photo and which turns a
   * white field into a visible white-to-charcoal wash on the dark theme.
   */
  flatImage?: boolean;
  /** Any non-empty value takes the card off the Work grid (and the hero)
      while keeping everything in it; admin's Hidden content puts it back. */
  hidden?: string;
  /** Optional dark-theme variant of `image`, shown while the site is dark. */
  imageDark?: string;
}

export interface CaseStudyStat {
  label: string;
  value: string;
}

export interface CaseStudyHighlight {
  icon: string;
  title: string;
  desc: string;
}

export interface CaseStudyItem {
  id: number;
  title: string;
  subtitle: string;
  image: string;
  duration: string;
  team: string;
  stats: CaseStudyStat[];
  highlights: CaseStudyHighlight[];
}

export interface SocialLink {
  name: string;
  icon: string;
  href: string;
}

/**
 * The Aristotle case study: a short project page whose sections are a reading
 * of the research rather than a process narrative. `intro`/`closing` are block
 * lists so paragraphs can be added between them in admin.
 */
export interface AristotleContent {
  backToPortfolio: string;
  brand: string;
  toc: string[];
  hero: Record<string, string>;
  overview: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: unknown[];
    featuresLabel: string;
    featuresList: string[];
    shot: string;
    shotDark: string;
    shotAlt: string;
  };
  origin: { eyebrow: string; titleLead: string; titleHighlight: string; intro: unknown[] };
  research: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: unknown[];
    findings: { title: string; body: string; source: string }[];
    closing: unknown[];
  };
  rethink: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: unknown[];
    keepsLabel: string;
    keeps: { title: string; body: string }[];
    changesLabel: string;
    changes: string[];
    isolateShot: string;
    isolateShotDark: string;
    isolateAlt: string;
    settingsShot: string;
    settingsShotDark: string;
    settingsAlt: string;
  };
  opportunity: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: unknown[];
    areas: { title: string; body: string }[];
    closing: unknown[];
  };
  next: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: unknown[];
    tests: string[];
    closingLabel: string;
    closing: unknown[];
  };
  sources: { label: string; items: { text: string; href: string }[] };
}

/**
 * A run of blocks an admin saved to stamp out again: a heading, its paragraph
 * and the card under it, kept together under a name. Stored on the content
 * root, so a group saved on one page can be dropped into any other.
 */
export interface BlockGroup {
  id: string;
  name: string;
  /** Deep copies, taken at save time: editing the original leaves these be. */
  blocks: unknown[];
}

export interface SiteContent {
  /** Saved block groups, in the order they were created. */
  blockGroups?: BlockGroup[];
  nav: {
    links: NavLink[];
  };
  hero: {
    title: string;
    subtitle: string;
    roleLabel: string;
    roleValue: string;
    /**
     * A caption per cluster of the hero's display zone, keyed by cluster id
     * (see CLUSTERS in HeroShowcase). Empty means no caption at all.
     */
    showcaseCaptions: Record<string, string>;
    /** Characters a second for the hero's typing reveal. */
    typeSpeed: string;
  };
  projects: {
    heading: string;
    viewProject: string;
    items: ProjectItem[];
    /* Free blocks inside the home page's case studies card, under its tiles:
       a grid, a card, a paragraph. Created on first insert. */
    caseStudiesBlocks?: unknown[];
  };
  caseStudies: {
    headingLead: string;
    headingHighlight: string;
    subtitle: string;
    readMore: string;
    items: CaseStudyItem[];
  };
  about: {
    headingLead: string;
    headingHighlight: string;
    bio1: string;
    bio2: string;
    skillsTitle: string;
    skills: string[];
  };
  contact: {
    headingLead: string;
    headingHighlight: string;
    subtitle: string;
    nameLabel: string;
    emailLabel: string;
    projectTypeLabel: string;
    messageLabel: string;
    submitLabel: string;
    submittedLabel: string;
    namePlaceholder: string;
    emailPlaceholder: string;
    messagePlaceholder: string;
    projectTypeDefault: string;
    projectTypeOptions: { value: string; label: string }[];
    altContactText: string;
    email: string;
    social: SocialLink[];
    quickLinks: NavLink[];
  };
  footer: {
    copyright: string;
    madeWithPre: string;
    madeWithPost: string;
    links: NavLink[];
  };
  arcatext: ArcatextContent;
  /** The Aristotle case study — see src/pages/Aristotle.tsx. */
  aristotle: AristotleContent;
  conversant: ConversantContent;
  usaa: UsaaContent;
  memberHome: MemberHomeContent;
  /**
   * Maps each project-page content key (e.g. "arcatext") to the Google Doc ID
   * whose "Project Page" tab mirrors it. Consumed by the external doc-sync
   * Apps Script (tools/sync-project-docs.gs), not the site itself. Add one
   * entry per new project page so the sync picks it up automatically.
   */
  projectDocs?: Record<string, string>;
}

export interface TitledItem {
  title: string;
  desc: string;
  /** For an insight card: the quote-board cluster it has evidence in. */
  quotes?: string;
}

/** One note on the wall: what was said, and enough to tell the speakers apart. */
export interface QuoteNote {
  text: string;
  /** A tag, not a name: "P12 · Spanish, 34", "T01 · teacher". */
  who?: string;
  /** Overrides the group's colour. One of the board's sticky colours. */
  color?: string;
}

/** One affinity subgroup inside a cluster: a heading and the notes under it. */
export interface QuoteGroup {
  title: string;
  notes: QuoteNote[];
}

/** The quotes behind one insight, grouped the way they were sorted. */
export interface QuoteCluster {
  /** Stable, and what a link carries (?quotes=<id>). */
  id: string;
  insight: string;
  groups: QuoteGroup[];
}

/** One item in a list-style canvas cell (the Features row). */
export interface CanvasItem {
  text: string;
  sub?: string[];
}

/** A cell in a canvas row, placed on the column grid by start and width. */
export interface CanvasBand {
  /** 1-based column the band starts in. */
  col: number;
  /** How many columns it covers. */
  span: number;
  /** Plain cell copy. */
  text?: string;
  /** Sub-lines under the copy. */
  sub?: string[];
  /** A bulleted cell instead of plain copy. */
  items?: CanvasItem[];
}

/** Row tints, keyed to the page's own tokens. */
export type CanvasTint =
  | 'focus'
  | 'offering'
  | 'value'
  | 'target'
  | 'major'
  | 'minor'
  | 'revenue'
  | 'ai'
  | 'plain';

export interface CanvasRow {
  label: string;
  /** `columns` draws the column headers; `bands` places its own cells. */
  kind: 'bands' | 'columns';
  tint: CanvasTint;
  bands: CanvasBand[];
}

export interface CanvasColumn {
  n: string;
  name: string;
}

export interface StrategyCanvas {
  eyebrow: string;
  title: string;
  intro: string;
  enlarge: string;
  close: string;
  optimizedForTitle: string;
  optimizedFor: string[];
  vpTitle: string;
  vp: string[];
  storeTitle: string;
  store: string;
  columns: CanvasColumn[];
  rows: CanvasRow[];
}

export interface ArcatextFlow {
  title: string;
  steps: string[];
  desc: string;
}

export interface ArcatextDecision {
  n: string;
  title: string;
  desc: string;
}

export interface ArcatextInsight {
  title: string;
  desc: string;
  response: string;
}

export interface ArcatextResponse {
  insight: string;
  response: string;
}

export interface ArcatextQuestion {
  n: string;
  q: string;
}

/** An optional image inside a section. */
export interface CaseStudyFigure {
  src: string;
  alt: string;
  caption: string;
  /** A built-in animation shown instead of an image. 'reword' is the keyboard
      walkthrough; empty means this slot holds an image. */
  demo?: string;
  /** What artwork belongs here. Shown only in admin, beside the upload frame
      -- it is direction for whoever fills the slot, not page copy, so it is
      never rendered to a visitor. */
  note: string;
}

/** The sections that may carry a figure -- deliberately not all of them. */
export type FigureSection =
  | 'whatItIs'
  | 'keyDecision'
  | 'solution'
  | 'tradeoff'
  | 'validation'
  | 'impact';

/**
 * One feature's case study. Every section field may be empty, and an empty
 * section is left off the page (it still shows in admin, so it can be filled
 * in). Same for a figure with no `src`.
 */
export interface ArcatextFeature {
  /** Also its route: `#/arcatext/<slug>`. */
  slug: string;
  title: string;
  /** The brief line on the strip's card; a plain string, not a block list. */
  body: string;
  /* Any non-empty value takes the case study off the strip while keeping all
     of its writing: admin's Hidden content panel lists it and puts it back.
     A string rather than a boolean so the ordinary text setter can write it. */
  hidden?: string;
  /* Takes the case study off the home page's case studies card only; its own
     page and the strip are untouched. Same string convention as `hidden`. */
  offHome?: string;
  /* Every section below is a list of prose blocks rather than one run of text,
     so admin can add, reorder and delete a paragraph, heading or element
     inside it. A plain string in the list still renders as a paragraph. */
  whatItIs: ProseItem[];
  whyItMattered: ProseItem[];
  problem: ProseItem[];
  constraints: ProseItem[];
  keyDecision: ProseItem[];
  solution: ProseItem[];
  tradeoff: ProseItem[];
  validation: ProseItem[];
  impact: ProseItem[];
  figures: Record<FigureSection, CaseStudyFigure>;
  /** This page's own section headings, keyed as `caseStudy` keys them. Seeded
      from the shared labels, so a page can be retitled without retitling the
      other five. */
  headings: Record<string, string>;
}

export interface ArcatextContent {
  backToPortfolio: string;
  brand: string;
  toc: string[];
  /** Persisted display order of section ids (e.g. "sec-01"), set by admin "Move". */
  sectionOrder?: string[];
  hero: {
    status: string;
    /** Heads the block, in the same style as the case study strip's. */
    eyebrow: string;
    title: string;
    /** The line under the name, before it became a block slot. Kept so an
        admin save from a browser holding the old shape still renders. */
    tagline?: string;
    /** The subheader under the name: a block list, so it can be removed and
        another one put in its place. Created on first insert. */
    subhead?: unknown[];
    subtitle: string;
    /** The company site behind the product; the icon beside the title opens
        it. Empty or missing and no icon is drawn. */
    siteUrl?: string;
    /** What that icon is called, for its tooltip and its accessible name. */
    siteLabel?: string;
    typeTags: string[];
    roleLabel: string;
    roleValue: string;
    platformLabel: string;
    platformValue: string;
    surfaceLabel: string;
    surfaceValue: string;
  };
  /** Heads the strip of feature case studies at the top of the page. */
  featuresTitle: string;
  features: ArcatextFeature[];
  /** Shared section labels for the per-feature case study pages. */
  caseStudy: {
    eyebrow: string;
    back: string;
    whatItIsTitle: string;
    whyItMatteredTitle: string;
    problemTitle: string;
    constraintsTitle: string;
    keyDecisionTitle: string;
    solutionTitle: string;
    tradeoffTitle: string;
    validationTitle: string;
    impactTitle: string;
  };
  overview: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    productTypeLabel: string;
    productTypeList: string[];
    originTitle: string;
    origin: string[];
    readingWritingTitle: string;
    readingWriting: string[];
    roleTitle: string;
    role: string[];
  };
  /** The interview wall behind the insights; opened from an insight card. */
  quoteBoard?: {
    label: string;
    intro: string;
    clusters: QuoteCluster[];
  };
  /** The product strategy canvas: one matrix of the four phases. */
  strategyCanvas?: StrategyCanvas;
  problem: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    opportunityEyebrow: string;
    opportunityLead: string;
    opportunityHighlight: string;
    problemsTitle: string;
    problems: TitledItem[];
    opportunitiesTitle: string;
    opportunities: TitledItem[];
    closing: string[];
  };
  strategy: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    second: string[];
    quoteLead: string;
    quoteHighlight: string;
    cards: TitledItem[];
    artifactEyebrow: string;
    artifactTitle: string;
    artifact: string[];
    aiEyebrow: string;
    aiTitle: string;
    ai: string[];
  };
  productSystem: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    flows: ArcatextFlow[];
    closing: string[];
  };
  decisions: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    items: ArcatextDecision[];
  };
  /**
   * Discovery and what came out of it. Its own section, between the problem
   * and the strategy: everything after it -- the strategy, the system, the
   * design decisions -- is a conclusion drawn from what is here, and a
   * conclusion read before its evidence is just an assertion.
   */
  research: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    statsLabel: string;
    stats: { value: string; label: string }[];
    /* Prose, so `ProseItem[]` rather than `string[]`: these run through
       `Paragraphs`, and the moment an admin restyles one of them -- or the
       editor saves a plain string back as a typed paragraph, which it does --
       the entry stops being a bare string. The narrower type was only ever
       true of the seed content. */
    discoveryTitle: string;
    discovery: ProseItem[];
    synthesisTitle: string;
    synthesis: ProseItem[];
    directionalTitle: string;
    directionalInsights: ArcatextInsight[];
    soWhatLabel: string;
    soWhatLead: string;
    soWhatHighlight: string;
    soWhat: ProseItem[];
    insightToResponseTitle: string;
    productResponses: ArcatextResponse[];
  };
  execution: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    competitiveTitle: string;
    competitive: string[];
    shippedTitle: string;
    outcomes: TitledItem[];
    launchEyebrow: string;
    launchLead: string;
    launchHighlight: string;
    launch: string[];
    launchQuestions: ArcatextQuestion[];
    plannedSignalsLabel: string;
    launchSignals: string[];
  };
  caseStudies: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    items: { title: string; question: string }[];
  };
  footerCta: {
    titleLead: string;
    titleHighlight: string;
    titleRest: string;
    getInTouch: string;
    backToProjects: string;
  };
}

export interface ConversantInsight {
  insight: string;
  response: string;
}

export interface ConversantWork {
  title: string;
  desc: string[];
}

export interface ConversantContent {
  backToPortfolio: string;
  brand: string;
  toc: string[];
  /** Persisted display order of section ids (e.g. "sec-01"), set by admin "Move". */
  sectionOrder?: string[];
  hero: {
    status: string;
    /** Heads the block, in the same style as the case study strip's. */
    eyebrow: string;
    title: string;
    /** The line under the name, before it became a block slot. Kept so an
        admin save from a browser holding the old shape still renders. */
    tagline?: string;
    /** The subheader under the name: a block list, so it can be removed and
        another one put in its place. Created on first insert. */
    subhead?: unknown[];
    subtitle: string;
    /** The company site behind the product; the icon beside the title opens
        it. Empty or missing and no icon is drawn. */
    siteUrl?: string;
    /** What that icon is called, for its tooltip and its accessible name. */
    siteLabel?: string;
    typeTags: string[];
    roleLabel: string;
    roleValue: string;
    platformLabel: string;
    platformValue: string;
    surfaceLabel: string;
    surfaceValue: string;
  };
  overview: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    productTypeLabel: string;
    productTypeList: string[];
    roleTitle: string;
    roleList: string[];
    usersLabel: string;
    usersList: string[];
    workstreamsLabel: string;
    workstreamsList: string[];
  };
  challenge: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    hmwLabel: string;
    hmwLead: string;
    hmwHighlight: string;
    intro: string[];
    contextTitle: string;
    context: string[];
  };
  discovery: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    processLabel: string;
    processSteps: string[];
    responsesTitle: string;
    responses: ConversantInsight[];
  };
  strategy: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    pillars: TitledItem[];
    quoteLead: string;
    quoteHighlight: string;
  };
  productSystem: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    models: UsaaFlowModel[];
    closing: string[];
  };
  selectedWork: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    items: ConversantWork[];
  };
  decisions: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    items: UsaaDecision[];
  };
  constraints: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    constraintsTitle: string;
    items: TitledItem[];
    collaborationTitle: string;
    collaboration: string[];
    collaboratorsLabel: string;
    collaborators: string[];
  };
  validation: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    questionsTitle: string;
    questions: UsaaQuestion[];
  };
  impact: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    highlights: string[];
    demonstratesTitle: string;
    demonstrates: string[];
    caseStudiesTitle: string;
    caseStudies: { title: string; question: string }[];
    confidentiality: string;
  };
  footerCta: {
    titleLead: string;
    titleHighlight: string;
    titleRest: string;
    getInTouch: string;
    backToProjects: string;
  };
}

export interface UsaaFlowModel {
  title: string;
  flow: string;
  desc: string;
}

export interface UsaaDecision {
  n: string;
  title: string;
  desc: string;
  tradeoff: string;
}

export interface UsaaResponse {
  insight: string;
  requirement: string;
  response: string;
}

export interface UsaaQuestion {
  n: string;
  q: string;
}

export interface UsaaContent {
  backToPortfolio: string;
  brand: string;
  toc: string[];
  /** Persisted display order of section ids (e.g. "sec-01"), set by admin "Move". */
  sectionOrder?: string[];
  hero: {
    status: string;
    /** Heads the block, in the same style as the case study strip's. */
    eyebrow: string;
    title: string;
    /** The line under the name, before it became a block slot. Kept so an
        admin save from a browser holding the old shape still renders. */
    tagline?: string;
    /** The subheader under the name: a block list, so it can be removed and
        another one put in its place. Created on first insert. */
    subhead?: unknown[];
    subtitle: string;
    /** The company site behind the product; the icon beside the title opens
        it. Empty or missing and no icon is drawn. */
    siteUrl?: string;
    /** What that icon is called, for its tooltip and its accessible name. */
    siteLabel?: string;
    typeTags: string[];
    roleLabel: string;
    roleValue: string;
    platformLabel: string;
    platformValue: string;
    surfaceLabel: string;
    surfaceValue: string;
  };
  overview: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    productTypeLabel: string;
    productTypeList: string[];
    roleTitle: string;
    roleList: string[];
  };
  challenge: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    hmwLabel: string;
    hmwLead: string;
    hmwHighlight: string;
    intro: string[];
    contextTitle: string;
    context: string[];
  };
  discovery: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    insights: TitledItem[];
    responsesTitle: string;
    responses: UsaaResponse[];
  };
  strategy: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    quoteLead: string;
    quoteHighlight: string;
  };
  productSystem: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    models: UsaaFlowModel[];
    closing: string[];
  };
  decisions: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    items: UsaaDecision[];
  };
  execution: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    blocks: TitledItem[];
  };
  validation: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    inputsLabel: string;
    inputs: string[];
    questionsTitle: string;
    questions: UsaaQuestion[];
  };
  impact: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    demonstratesTitle: string;
    demonstrates: string[];
    caseStudiesTitle: string;
    caseStudies: { title: string; question: string }[];
    confidentiality: string;
  };
  footerCta: {
    titleLead: string;
    titleHighlight: string;
    titleRest: string;
    getInTouch: string;
    backToProjects: string;
  };
}

export interface MemberHomeContent {
  backToPortfolio: string;
  brand: string;
  toc: string[];
  /** Persisted display order of section ids (e.g. "sec-01"), set by admin "Move". */
  sectionOrder?: string[];
  hero: {
    status: string;
    /** Heads the block, in the same style as the case study strip's. */
    eyebrow: string;
    title: string;
    /** The line under the name, before it became a block slot. Kept so an
        admin save from a browser holding the old shape still renders. */
    tagline?: string;
    /** The subheader under the name: a block list, so it can be removed and
        another one put in its place. Created on first insert. */
    subhead?: unknown[];
    subtitle: string;
    /** The company site behind the product; the icon beside the title opens
        it. Empty or missing and no icon is drawn. */
    siteUrl?: string;
    /** What that icon is called, for its tooltip and its accessible name. */
    siteLabel?: string;
    typeTags: string[];
    roleLabel: string;
    roleValue: string;
    platformLabel: string;
    platformValue: string;
    surfaceLabel: string;
    surfaceValue: string;
  };
  overview: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    productTypeLabel: string;
    productTypeList: string[];
    roleTitle: string;
    roleList: string[];
    statsLabel: string;
    stats: HeroStat[];
  };
  challenge: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    hmwLabel: string;
    hmwLead: string;
    hmwHighlight: string;
    intro: string[];
    contextTitle: string;
    context: string[];
  };
  discovery: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    insights: TitledItem[];
    responsesTitle: string;
    responses: UsaaResponse[];
  };
  strategy: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    pillars: TitledItem[];
    quoteLead: string;
    quoteHighlight: string;
  };
  productSystem: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    models: UsaaFlowModel[];
    closing: string[];
  };
  decisions: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    items: UsaaDecision[];
  };
  execution: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    blocks: TitledItem[];
  };
  validation: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    inputsLabel: string;
    inputs: string[];
    questionsTitle: string;
    questions: UsaaQuestion[];
  };
  impact: {
    eyebrow: string;
    titleLead: string;
    titleHighlight: string;
    intro: string[];
    highlights: string[];
    demonstratesTitle: string;
    demonstrates: string[];
    caseStudiesTitle: string;
    caseStudies: { title: string; question: string }[];
    confidentiality: string;
  };
  footerCta: {
    titleLead: string;
    titleHighlight: string;
    titleRest: string;
    getInTouch: string;
    backToProjects: string;
  };
}
