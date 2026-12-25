// All storytelling copy lives here, so text can be edited without touching layout code.
// Blob positions per section and screen size live in components/blob/config.ts.

export const story = {
  // WEB-06: the company tagline (main-branch hero) + the main-branch lead. No statistics: the former
  // "12+ ideas launched" / "4.9 partner rating" were unverified and are removed from the page.
  hero: {
    eyebrow: 'Digital innovation studio', // kept for reference; WEB-06.1 no longer renders a kicker
    title: 'Innovation conquers',
    accent: 'limits.',
    body: 'FSudoLab partners with ambitious teams to turn complex challenges into clear, useful, and beautifully engineered digital experiences.', // main-branch hero lead
    primary: 'Free consultation', // → mailto:hello@fsudolab.com
    secondary: 'See our work', // → http://portfolio.fsudolab.com/
    scrollCue: 'Scroll to explore',
  },
  spark: {
    chapter: 'Chapter 01 — The spark',
    title: 'Every great product begins as something',
    accent: 'unformed.',
    body: 'A hunch. A problem that will not go away. A shape without edges. That is exactly where we like to start.',
    bg: '#0f1230',
  },
  method: {
    chapter: '03 — Our process',
    title: 'We make complexity feel',
    accent: 'possible.',
    body: 'FSudoLab is a digital innovation studio for teams ready to turn ambitious ideas into useful, lasting products.',
    quote: 'The best digital work is not made to fit everyone. It is engineered to fit you.',
    bg: '#11142f',
    steps: [
      { name: 'Discover', text: 'Find the signal, sharpen the direction, and align everyone around the opportunity.' },
      { name: 'Design', text: 'Create intuitive identities and experiences that people understand and remember.' },
      { name: 'Deliver', text: 'Build dependable digital products that move from first release to lasting momentum.' },
    ],
  },
  // Selected work: the featured project the Deliver box turns into. Swap in a client project
  // (image 16:10 in /public/work/, detailOrigin = the spot the close-up starts on) when you have one.
  work: {
    chapter: 'Selected work',
    project: 'FSudoLab website',
    tag: 'Studio project',
    summary: 'A young studio has seconds to explain itself, so we turned our homepage into a short scroll story that shows a rough idea becoming a real product.',
    // WEB-06: a capture of the redesigned hero (the former image showed the unverified hero statistics;
    // /work/fsudolab-hero.webp is kept in the repo, unused).
    image: '/work/fsudolab-website-2026.jpg',
    imageAlt: 'The FSudoLab homepage hero: “Innovation conquers limits.” beside the violet blob',
    address: 'fsudolab.com',
    detailOrigin: '70% 28%', // zoom origin that centres the 2.6× close-up on the hero headline
    link: '',
    linkLabel: 'View case study',
    bg: '#F4EFFA', // WEB-06.1: ivory, one light tone across the site
  },
  // About FSudoLab (WEB-02, restored from the main-branch About section). Sources, all existing copy:
  // title/kind = "digital innovation studio" + "ambitious teams" (main hero/About); body = main hero lead;
  // facts = ourStory, main About paragraph, the method steps + hero body, the main About point of view.
  about: {
    chapter: '01 — About FSudoLab',
    title: 'A digital innovation studio for',
    accent: 'ambitious teams.',
    body: 'We are strategists, designers and engineers who start with a hunch, shape it together with you, and build it to last.',
    // WEB-06.1, restored from the original website (main branch About): the company definition, the point of
    // view and its "FS / 2026" mark; plus the opening of the team's Our story and its three disciplines.
    lead: 'FSudoLab is a digital innovation studio for teams ready to turn ambitious ideas into useful, lasting products.',
    pointOfViewLabel: 'Our point of view',
    pointOfView: 'The best digital work is not made to fit everyone. It is engineered to fit you.',
    mark: 'FS / 2026',
    storyLabel: 'Our story',
    story: 'FSudoLab started with a few late nights and a simple belief.',
    disciplines: ['Strategy', 'Design', 'Technology'],
    kind: 'Digital innovation studio',
    facts: [
      { term: 'Who we work with', detail: 'Teams ready to turn ambitious ideas into useful, lasting products.' },
      { term: 'How we work', detail: 'Discover, design and deliver: from the first sketch to the working release.' },
      { term: 'What we believe', detail: 'The best digital work is not made to fit everyone. It is engineered to fit you.' },
    ],
    primary: 'See what we offer',
    secondary: 'Free consultation',
    bg: '#F4EFFA',
  },
  // "What we offer" — shown right after About. Each service has an example of what you get.
  services: {
    eyebrow: '02 — Services',
    chapter: 'What we offer',
    title: 'From first idea to',
    accent: 'lasting product.',
    body: 'Pick one step or bring us in for the whole journey. Every engagement ends with something real you can use.',
    bg: '#150E24', // WEB-06.1: night violet, the site's dark tone
    items: [
      {
        name: 'Strategy & discovery',
        text: 'We dig into the problem, the people and the market until the direction is obvious.',
        example: 'A one-week discovery sprint that turns a rough idea into a clear brief, user flows and a roadmap.',
      },
      {
        name: 'Brand & product design',
        text: 'Identities and interfaces people understand at a glance and remember afterwards.',
        example: 'A logo, colour and type system plus clickable app screens, ready to test with real users.',
      },
      {
        name: 'Web & mobile development',
        text: 'Fast, dependable websites, web apps and mobile apps, built to grow with you.',
        example: 'A booking web app with an admin dashboard and an Android/iOS companion app.',
      },
      {
        name: 'Launch & care',
        text: 'We ship, measure and keep improving, so the product keeps its momentum after launch.',
        example: 'Store release, analytics set-up and monthly updates with new features and fixes.',
      },
    ],
  },
  // The showcase film (WEB-02): the official 1080p film, played only when the visitor asks, with sound.
  // Title from the film's own captions. (The previous team clip, /video/fsudolab_team.MP4, is kept in
  // /public but no longer used anywhere.)
  // Sudo pass (6A): FSudoLab's own SaaS products. DRAFT copy for Gio's review. Only the facts Gio supplied: no invented
  // features, numbers, customers, logos or pricing, and no competitor names. No product URLs yet: "Coming soon".
  products: {
    eyebrow: 'Our products',
    title: 'Products we build',
    accent: 'and run.',
    lead: 'Beyond client work, we make our own software. Seven products, each built for one job and built to last.',
    bg: '#150E24',
    items: [
      {
        id: 'juant',
        name: 'JuanT',
        kind: 'HR workspace',
        tagline: 'People work better here.',
        body: 'An HR workspace built for Philippine teams — bringing employee records, attendance, schedules, leave approvals, and payslips together in one place.',
        points: ['Employee profiles & documents', 'Attendance, schedules & leave', 'Clear payslip records'],
        accent: '#5468FF',
        cta: 'Visit JuanT',
        url: 'https://juant.fsudolab.com/',
        domain: 'juant.fsudolab.com',
        preview: '/products/juant.webp',
      },
      {
        id: 'hear',
        name: 'Hear',
        kind: 'Confidential workplace reporting',
        tagline: 'Your voice matters. Let it be heard.',
        body: 'Raise a workplace concern confidentially, track it by case code, and follow every step through a clear, documented due process — from report to Notice to Explain and Notice of Decision.',
        points: ['Confidential HR-only reporting', 'Live case-code tracking', 'Structured due-process workflow'],
        accent: '#3FC1B0',
        cta: 'Visit Hear',
        url: 'https://hear.fsudolab.com/',
        domain: 'hear.fsudolab.com',
        preview: '/products/hear.webp',
      },
      {
        id: 'meetasco',
        name: 'Meetasco',
        kind: 'Kanban & QA work management',
        tagline: 'Plan the work. Move it forward.',
        body: 'One calm workspace for Kanban boards, lists, deadlines, and QA acceptance checklists — free for up to 20 people on a board so small teams always know what’s next and what’s done.',
        points: ['Kanban boards & table views', 'Built-in QA acceptance checklists', 'Deadlines, priorities & team invites'],
        accent: '#C13AD1',
        cta: 'Visit Meetasco',
        url: 'https://meetasco.vercel.app/welcome',
        domain: 'meetasco.vercel.app',
        preview: '/products/meetasco.webp',
      },
      // WEB-08: Gio's fourth product. The name is exactly "Inventries" (not "Inventories"). Tagline, description,
      // accent and preview are DRAFT design proposals from the brief; the points only restate that description (no
      // invented capabilities, integrations, customers, pricing, availability or URL).
      {
        id: 'inventries',
        name: 'Inventries',
        kind: 'Inventory management',
        tagline: 'Know your stock. Stay in control.',
        body: 'An inventory management SaaS designed to help businesses organize and manage their inventory.',
        points: ['Organize inventory', 'Manage stock', 'Made for businesses'],
        accent: '#E5AE56',
        cta: 'Coming soon',
      },
      {
        id: 'accountra',
        name: 'Accountra',
        kind: 'Accounting SaaS',
        tagline: 'Clear books. Confident decisions.',
        body: 'An accounting SaaS service designed to keep bookkeeping, ledgers, and financial workflows organized in one place.',
        points: ['Accounting workflows', 'Organized ledgers', 'Built for businesses'],
        accent: '#22C55E',
        cta: 'Coming soon',
      },
      {
        id: 'genarchives',
        name: 'GenArchives',
        kind: 'Digital archives',
        tagline: 'Preserve what matters. Find it fast.',
        body: 'A digital archiving platform built to organize, preserve, and retrieve important records and collections effortlessly.',
        points: ['Structured archives', 'Long-term preservation', 'Fast record retrieval'],
        accent: '#F0648C',
        cta: 'Coming soon',
      },
      {
        id: 'skedmii',
        name: 'Skedmii',
        kind: 'Scheduling & Appointments',
        tagline: 'Book smarter. Never miss a slot.',
        body: 'A scheduling and appointment system designed to streamline bookings, calendars, and client reminders in one smooth flow.',
        points: ['Smart appointment booking', 'Real-time calendar sync', 'Automated reminders'],
        accent: '#38BDF8',
        cta: 'Coming soon',
      },
    ],
  },
  film: {
    chapter: '05 — Showcase',
    title: 'Ideas, turned into real, working software.',
    label: 'FSudoLab showcase film',
    youtubeId: 'IU1tapENB7I',
    youtubeUrl: 'https://youtu.be/IU1tapENB7I',
    src: '/video/fsudolab-showcase-1080p.mp4',
    poster: '/video/fsudolab-showcase-poster-2026.jpg', // WEB-06.3 final: an authentic frame of the new film (t = 10.4 s); the old poster files are kept
    duration: '1 min 20 s', // WEB-06.3: the film was replaced with a new 80.07 s version (2026-12-03, 13:26); the old cut was 62 s
    durationIso: 'PT1M20S',
    bg: '#F4EFFA', // WEB-06.1: the film is presented on ivory
  },
  // "Meet our team": one card per member.
  // To add a photo, put it in /public/team/ and set photo: '/team/name.webp'.
  insights: {
    chapter: 'Chapter 04 — The people behind it',
    title: 'Meet our team',
    body: 'The people turning hunches into shipped products. Keep scrolling to meet them.',
    bg: '#0f1230',
    members: [
      { name: 'Team member', role: 'Project manager', photo: '' },
      { name: 'Team member', role: 'Lead developer', photo: '' },
      { name: 'Team member', role: 'UI/UX designer', photo: '' },
      { name: 'Team member', role: 'Full-stack developer', photo: '' },
      { name: 'Team member', role: 'Quality assurance', photo: '' },
    ],
  },
  // "Our story": the paragraph lights up word by word as you scroll; chips float around it.
  ourStory: {
    chapter: 'Our story',
    text: 'FSudoLab started with a few late nights and a simple belief: the best digital work is not made to fit everyone, it is engineered to fit you. We are strategists, designers and engineers who start with a hunch, shape it together with you, and build it to last.',
    chips: ['Strategy', 'Design', 'Technology'],
    bg: '#f7f3fb',
  },
  // Partners strip: each logo opens a pop-up. Fill in `about` (who they are) and `together`
  // (what you built with them); empty fields are simply left out of the pop-up.
  partners: {
    chapter: '06 — Collaborations',
    title: 'Trusted collaborations',
    body: 'People we build with, growing a circle of ambitious teams building what comes next.',
    bg: '#F4EFFA',
    items: [
      { name: 'CWM', logo: '/partners/CWM.webp', kind: 'Collaboration', about: '', together: '', link: '' },
      { name: 'Genzslangs', logo: '/partners/genzslangs.webp', kind: 'Collaboration', about: '', together: '', link: '' },
      { name: 'JuanT', logo: '/partners/JuanT.webp', kind: 'Collaboration', about: '', together: '', link: '' },
      { name: 'Jentaime', logo: '/partners/jentaime_logo.webp', kind: 'Collaboration', about: '', together: '', link: '' },
      { name: 'SmartFshop', logo: '/partners/smartFshop.webp', kind: 'Collaboration', about: '', together: '', link: '' },
      { name: 'Smart Farming', logo: '/partners/smartfarming.webp', kind: 'Collaboration', about: '', together: '', link: '' },
      { name: 'Amen-Matt', logo: '/partners/Amen-Matt.webp', kind: 'Collaboration', about: '', together: '', link: '' },
    ],
  },
  // Testimonials: PLACEHOLDERS — replace each quote, name and role with a real one (and get the
  // person's permission before publishing it). `partner` should match a name in partners.items.
  // WEB-06.2: the reusable Selected work showcase (components/selected-work.tsx). Only projects with `approved: true`
  // are shown publicly; with none approved the section is not rendered at all (internal preview: ?preview=work).
  // The studio's own website is real work, but on its own it is too thin to present as a portfolio, so it is held back.
  selectedWork: {
    title: 'Selected work',
    lead: 'Ideas in motion, translated into useful digital experiences.', // main-branch Selected work line
    items: [
      {
        title: 'FSudoLab website',
        category: 'Studio project',
        year: '2026',
        summary: 'A young studio has seconds to explain itself, so we turned our homepage into a short scroll story that shows a rough idea becoming a real product.',
        image: '/work/fsudolab-website-2026.jpg',
        imageAlt: 'The FSudoLab homepage hero: “Innovation conquers limits.” beside the violet blob',
        link: '',
        approved: false,
      },
    ],
  },
  testimonials: {
    chapter: 'In their words',
    title: 'What our partners say',
    bg: '#F4EFFA',
    items: [
      { quote: 'Placeholder testimonial. Replace this with a real quote from a partner about what it was like to work with FSudoLab.', name: 'Client name', role: 'Role, Company', partner: 'CWM' },
      { quote: 'Placeholder testimonial. A sentence or two on the result you delivered together works best — keep it short and specific.', name: 'Client name', role: 'Role, Company', partner: 'Smart Farming' },
      { quote: 'Placeholder testimonial. Ask a partner what changed for them after the launch, and put their answer here.', name: 'Client name', role: 'Role, Company', partner: 'JuanT' },
      { quote: 'Placeholder testimonial. One honest line from a happy partner beats a long paragraph.', name: 'Client name', role: 'Role, Company', partner: 'Genzslangs' },
    ],
  },
  contact: {
    chapter: '07 — Contact',
    // WEB-06.1: the original website's contact heading (main branch), then the team's question and former hero line
    kicker: 'Have a challenge?',
    title: 'Let’s make the next thing matter.',
    lead: 'What are you working on? Bring us the rough idea. We design and build digital products, from the first sketch to the working release.',
    email: 'hello@fsudolab.com',
    cta: 'Free consultation',
    mailto: 'mailto:hello@fsudolab.com?subject=Free%20Consultation%20%E2%80%94%20FSudoLab',
    socials: [
      { id: 'tiktok', label: 'TikTok', href: 'https://www.tiktok.com/@fsudolab?_r=1&_t=ZS-9BugWoGGqWu' },
      { id: 'facebook', label: 'Facebook', href: 'https://www.facebook.com/share/1QRc5iw2ur/?mibextid=wwXIfr' },
      { id: 'instagram', label: 'Instagram', href: 'https://www.instagram.com/fsudolab?jplx=MWUxdG9vZTYybGhkbA%3D%3D&utm_source=qr' },
      { id: 'youtube', label: 'YouTube', href: 'https://youtube.com/@fsudolab?si=mPoyIPOSQ9uk2eP1' },
      { id: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/company/fsudolab/' },
    ],
    bg: '#21182F',
  },
}
