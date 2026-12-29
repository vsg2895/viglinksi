/**
 * All user-facing and SEO-facing wording for this site.
 *
 * The KEY STRUCTURE is identical across idevaffiliation, winpalack, roulettingo
 * and viglinksi — same groups, same keys, same order — so the four apps stay
 * interchangeable and a component written for one works on all of them.
 *
 * The WORDS are unique to this site. That is not decoration: the brands are
 * separate domains serving the same catalogue, and if they shipped the same
 * titles, descriptions and headings, Google would treat them as duplicate
 * content and suppress all but one. Every string that reaches a <title>, a meta
 * description, an <h1>/<h2> or a JSON-LD field must read differently here than
 * on the sibling sites.
 *
 * viglinksi's angle, taken from the design in sites/Viglinksi.html: the auditor
 * who reads the small print — ranked on payout reliability, bonus fairness and
 * complaint history.
 */
export const COPY = {
  // Site-wide identity. These feed the root layout's fallback <title>, the
  // default meta description, the Organization/WebSite JSON-LD and the default
  // og:/twitter: description — i.e. every page that does not set its own.
  //
  // `description` must stay distinct from `home.metaDescription`: the home page
  // overrides it, so if the two matched, the site would simply be duplicating
  // itself across the pages that fall back to this one (the legal pages, the
  // 404, and any CMS page with no meta description authored in the admin).
  site: {
    titleTail: 'Casino Audits, Payout Records & Bonus Terms',
    description:
      'is an independent casino audit desk: we read the terms, test the withdrawals and publish what we find before you sign up.',
    keywords: [
      'independent casino audit',
      'casino payout reliability',
      'bonus wagering terms explained',
      'casino complaint history',
      'casino withdrawal limits',
    ],
  },
  nav: {
    casinos: 'Casinos',
    // The page lists every visible bonus, flat and ungrouped, so the menu
    // says what is behind it. winpalack keeps "Special Offers": its page is
    // the grouped bonus-area view and is a different thing.
    specialOffers: 'Bonuses',
    categories: 'Categories',
    // First row inside the header and footer dropdowns: the parent's own page.
    allCasinos: 'All Casinos',
    allOffers: 'All Offers',
  },
  home: {
    bonus: 'Bonuses',
    seeMore: 'See more',
    seeAllBonuses: 'See All Bonuses',
    /**
     * The VISIBLE heading over the bonus-type row.
     *
     * The row used to carry no heading at all — the chips were taken to
     * speak for themselves. They do not: arriving mid-page at a band of
     * unlabelled buttons between the hero and the casino list, there is
     * nothing saying what the set IS, and nothing a screen reader can
     * announce for the landmark beyond a generic label nobody wrote for
     * this page.
     *
     * Worded differently on every domain, like every other <h2> here:
     * eleven sites serve one catalogue, and a shared heading is
     * duplicate content.
     */
    bonusTypesTitle: 'Bonus Categories',
    heroEyebrow: 'The Audit Desk',
    // Split in two so the JSX keeps its emphasised <em> while the words change.
    heroHeadline: 'Casino reviews that read',
    heroHighlight: 'the terms before you do',
    heroSubtitle:
      'Ranked by payout reliability, bonus fairness and complaint history.',
    topCasinosTitle: 'The Audited List',
    topCasinosSubtitle: 'Every operator below cleared our audit. Narrow the list by category.',
    featuredCasinos: 'See The Audit',
    specialOffers: 'Fair-Wagering Offers',
    viewAll: 'View All',
    // Leads the home <title>; the year and brand are appended in page.tsx.
    homeTitle: 'Casino Audits: Payouts & Terms',
    faqTitle: 'What Players Ask Us Before Signing Up',
    metaDescription:
      'Online casinos audited on payout reliability, bonus fairness and complaint history.',
  },
  casinos: {
    pageTitle: 'Every Casino We Have Audited',
    pageDescription:
      'Casino reviews that start with the terms and conditions — payout reliability, bonus fairness and complaint history, documented.',
    // Meta-description fallback for a casino review page. Casino records are
    // GLOBAL master data shared by every site, so without a per-site line here
    // all four domains would ship the identical description for the same casino.
    // Short per-site tail appended to an ADMIN-ENTERED casino meta description.
    // Casino records are shared by every site, so without this the same
    // description would ship on all four domains the moment the field is filled.
    // Appended to og:title / twitter:title on a casino review. The casino's
    // own meta_title is shared master data, so without this every domain
    // shipped an IDENTICAL share-card title for the same casino.
    // H2 over the offers block on a casino page. The literal 'Special Offers'
    // was hardcoded in the component on all six sites — an identical H2 on
    // every review page in the network.
    offersHeading: 'Audited Offers',
    // Tail of the summary H2: `{casino.name} at a glance`.
    glanceHeadingTail: 'at a glance',
    reviewTitleTail: 'Terms & Payouts Audited',
    reviewSignature: 'Audited before it was listed.',
    reviewSummary: 'audited on payout reliability, bonus fairness and complaint history.',
    visitCasino: 'Open Casino',
    readReview: 'Read The Audit',
    rating: 'Audit Score',
    noResults: 'No audited casino fits those filters yet.',
  },
  /**
   * The page behind one bonus type (/bonuses/[slug]).
   *
   * `metaSuffix` is appended to the type's name when the admin wrote no
   * description, so the meta line is still specific to the page rather than
   * boilerplate shared by eight of them.
   */
  bonusCategory: {
    metaSuffix: 'every bonus of this kind currently listed here, with the terms that apply.',
    countOne: 'bonus',
    countMany: 'bonuses',
  },

  specialOffers: {
    pageTitle: 'Offers With Wagering We Would Accept',
    pageDescription:
      'Bonus offers whose wagering requirements, game weighting and withdrawal caps are stated in full before you claim.',
    // Appended to an offer's (shared) bonus text so the four sites do not ship
    // an identical meta description for the same offer.
    offerMetaSuffix: 'Audited for wagering fairness, with the game weighting stated before you claim.',
    claim: 'Claim Offer',
    noResults: 'No offer has passed the audit at the moment.',
  },
  categories: {
    pageTitle: 'Audited By Category',
    pageDescription:
      'Browse audited casinos by payout speed, game type and the fairness of their bonus terms.',
    // Meta-description tail for a single category page. Category records are
    // shared master data, so this is what keeps the four sites distinct there.
    categoryMetaSuffix: 'audited on payout reliability, bonus fairness and complaint history before listing.',
    noResults: 'Nothing audited in this category yet.',
  },
  newsletter: {
    title: 'Delistings, In Your Inbox',
    subtitle: 'We email when a casino is removed from the list — and when one earns a place on it.',
    placeholder: 'Email for audit updates',
    // The field's ACCESSIBLE NAME, separate from the placeholder above. A
    // placeholder is NOT a label: it disappears on the first keystroke, so
    // this is the only name the field has once somebody starts typing — and
    // it should name the field, not do the selling the placeholder does.
    emailLabel: 'Email address',
    button: 'Subscribe',
    // Shown while the address is being checked. The subscribe request now
    // waits on a live address-validation call, so the button has to say so
    // rather than just dimming for a second or two.
    checking: 'Checking…',
        // The spam line is NOT optional wording. This is a double opt-in list: an
    // unconfirmed subscriber never receives anything again, and the verify mail
    // is the single most likely message to be filtered — new sender, one link,
    // no history. Telling people where to look is the difference between a
    // signup and a dead row.
    success:
      'One step left — confirm the link in your inbox to start receiving audit updates. '
      + 'Not in your inbox? Try the spam or junk folder.',
    // Shown when the API reports email_sent=false — the site is still
    // collecting addresses but its sending is switched off in the admin.
    // Promising an inbox (and a spam folder to search) for mail that will
    // never arrive is worse than not collecting the address at all.
    successNoEmail:
      "You're on the list. Confirmation emails are switched off on this site for now.",
    error: 'That did not register. Please try again in a moment.',
  },
  footer: {
    // Short brand blurb in the footer, above the legal links.
    //
    // KEEP THIS UNDER ~72 CHARACTERS. The footer's brand column is
    // (1152 - 32 padding - 40 gap) / 2 = 540px at the sm: breakpoint where the
    // grid becomes two columns, and the text renders at 14px — about 77
    // characters to a line. Anything longer wraps to a second line, which is
    // what this wording was trimmed to fix. It still wraps on a phone, where a
    // single column is ~340px; that is unavoidable for any real sentence and is
    // the correct behaviour there.
    tagline:
      'An independent audit desk. We test payouts and publish results — 18+.',
    // Registered postal address, shown beside the copyright line. A physical
    // address in the footer is what mailbox providers and the gambling
    // affiliate compliance checks both look for, and it must match the address
    // used in the email templates.
    postalAddress: '14 Fernwood Avenue, Ashcombe, Devon, EX15 2NR, United Kingdom',
    disclaimer:
      'Gambling carries real financial risk and is for adults aged 18 and over only. Treat it as entertainment, never as income, and stop when it stops being fun.',
  },
  errors: {
    notFound: 'No page at this address. It may have been retired after a re-audit.',
    apiError: 'This section did not load. Please refresh in a moment.',
  },
  reviews: {
    heading: 'Player Reviews',
    empty: 'No reviews yet \u2014 be the first to share your experience.',
    formTitle: 'Write A Review',
    formIntro: 'Your review appears on this page as soon as you post it.',
    nameLabel: 'Your name',
    emailLabel: 'Email (optional, never published)',
    ratingLabel: 'Rating',
    titleLabel: 'Headline (optional)',
    bodyLabel: 'Your review',
    namePlaceholder: 'First name or nickname',
    emailPlaceholder: 'you@example.com',
    titlePlaceholder: 'One line on what the audit missed',
    bodyPlaceholder: 'What was your experience \u2014 payouts, support, verification?',
    submit: 'Submit Review',
    // Two outcomes, because the site can run pre- or post-moderation
    // (Sites -> Publish reviews immediately). The API reports which one
    // applied; promising the wrong one is a promise the page then breaks.
    success: 'Thanks \u2014 your review is now live. Scroll up to see it.',
    successPending: 'Thanks \u2014 your review has been submitted and will appear once approved.',
    error: 'That did not send. Please check the form and try again.',
    ratingSummary: (avg: number, total: number) =>
      `${avg.toFixed(1)} out of 5 from ${total} ${total === 1 ? 'review' : 'reviews'}`,
  },
  // Labels on the phone-only hide / show toggle above each chip list.
  collapse: {
    casinoCategories: 'Casino categories',
    bonusTypes: 'Bonus types',
  },
} as const
