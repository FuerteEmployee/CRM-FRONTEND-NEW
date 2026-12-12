export type Lang = "en" | "gu";
export type ThemeId = "purple" | "crm" | "crmDark";

export type BiText = { en: string; gu: string };

export interface ThemePalette {
  id: ThemeId;
  isLight: boolean;
  label: BiText;
  coreHex: string;
  wireHex: string;
  ringHex: string;
  pulseHex: string;
  primaryText: string;
  primaryBg: string;
  primaryHover: string;
  borderAccent: string;
  hoverBorder: string;
  pillBg: string;
  gradientTitle: string;
  orbA: string;
  orbB: string;
}

export const LANDING_THEMES: Record<ThemeId, ThemePalette> = {
  purple: {
    id: "purple",
    isLight: true,
    label: { en: "Lavender SaaS (Default)", gu: "લેવેન્ડર SaaS (ડિફોલ્ટ)" },
    coreHex: "#6938EF", // Primary purple
    wireHex: "#8B5CF6", // Secondary purple
    ringHex: "#A78BFA",
    pulseHex: "#6938EF",
    primaryText: "text-[#6938EF]",
    primaryBg: "bg-[#6938EF]",
    primaryHover: "hover:bg-[#5B21B6]",
    borderAccent: "border-purple-200",
    hoverBorder: "hover:border-[#8B5CF6]",
    pillBg: "bg-[#F7F5FF] text-[#6938EF] border-purple-200",
    gradientTitle: "from-[#6938EF] via-[#8B5CF6] to-indigo-600",
    orbA: "bg-[#8B5CF6]/20",
    orbB: "bg-purple-300/30",
  },
  crm: {
    id: "crm",
    isLight: true,
    label: { en: "CRM Classic Blue", gu: "CRM ક્લાસિક બ્લુ" },
    coreHex: "#2563eb",
    wireHex: "#0ea5e9",
    ringHex: "#22c55e",
    pulseHex: "#1d4ed8",
    primaryText: "text-blue-600",
    primaryBg: "bg-blue-600",
    primaryHover: "hover:bg-blue-700",
    borderAccent: "border-blue-200",
    hoverBorder: "hover:border-blue-400",
    pillBg: "bg-blue-50 text-blue-700 border-blue-200",
    gradientTitle: "from-blue-600 via-sky-500 to-emerald-500",
    orbA: "bg-blue-400/20",
    orbB: "bg-sky-300/25",
  },
  crmDark: {
    id: "crmDark",
    isLight: false,
    label: { en: "Midnight Purple", gu: "મિડનાઇટ પર્પલ" },
    coreHex: "#6938EF",
    wireHex: "#8B5CF6",
    ringHex: "#22d3ee",
    pulseHex: "#ffffff",
    primaryText: "text-purple-300",
    primaryBg: "bg-[#6938EF]",
    primaryHover: "hover:bg-[#7C3AED]",
    borderAccent: "border-purple-500/40",
    hoverBorder: "hover:border-[#8B5CF6]",
    pillBg: "bg-purple-500/15 text-purple-200 border-purple-400/30",
    gradientTitle: "from-purple-300 via-violet-200 to-cyan-300",
    orbA: "bg-[#6938EF]/25",
    orbB: "bg-indigo-500/20",
  },
};

export const HERO_COUNTERS: Array<{
  id: string;
  target: number;
  suffix: string;
  label: BiText;
}> = [
  { id: "modules", target: 13, suffix: "+", label: { en: "Unified CRM Modules", gu: "એકીકૃત CRM મોડ્યુલ્સ" } },
  { id: "pillars", target: 6, suffix: "", label: { en: "Interactive 3D Pillars", gu: "ઇન્ટરેક્ટિવ 3D પિલર્સ" } },
  { id: "encryption", target: 256, suffix: "-Bit", label: { en: "AES Vault Security", gu: "AES વોલ્ટ સુરક્ષા" } },
  { id: "automation", target: 99, suffix: "%", label: { en: "Workflow Automation", gu: "ઓટોમેશન કાર્યક્ષમતા" } },
];

export const ANALYTICS_REVENUE_SERIES = [
  { month: "Jul", revenue: 64, leads: 210, converted: 68 },
  { month: "Aug", revenue: 78, leads: 265, converted: 89 },
  { month: "Sep", revenue: 92, leads: 310, converted: 114 },
  { month: "Oct", revenue: 118, leads: 380, converted: 146 },
  { month: "Nov", revenue: 136, leads: 435, converted: 172 },
  { month: "Dec", revenue: 168, leads: 512, converted: 208 },
];

export const ANALYTICS_MODULE_ADOPTION = [
  { name: "Leads & AI", score: 96 },
  { name: "Billing", score: 94 },
  { name: "Projects", score: 89 },
  { name: "HRMS", score: 92 },
  { name: "Vault 2FA", score: 98 },
];

export interface CrmModuleSpec {
  id: string;
  pillarId: string;
  iconName: string;
  badge: BiText;
  name: BiText;
  tagline: BiText;
  whatItDoes: BiText;
  howItWorks: [BiText, BiText, BiText];
  highlights: BiText[];
  previewMock: {
    title: BiText;
    rows: Array<{ label: BiText; value: BiText; tone?: "blue" | "green" | "amber" | "purple" | "red" }>;
  };
}

export interface CrmPillar {
  id: string;
  orbitIndex: number;
  colorHex: string;
  accentClass: string;
  glowClass: string;
  iconName: string;
  title: BiText;
  shortLabel: BiText;
  summary: BiText;
  orbitPos: [number, number, number];
}

export const UI_COPY = {
  brandFallback: { en: "Fuerte CRM", gu: "Fuerte CRM" },
  navModules: { en: "3D Modules", gu: "3D મોડ્યુલ્સ" },
  navPlans: { en: "Plans & Signup", gu: "પ્લાન અને સાઇનઅપ" },
  navLogin: { en: "Log In", gu: "લોગ ઇન" },
  heroPill: {
    en: "Interactive Three.js + GSAP 3D Platform Tour",
    gu: "ઇન્ટરેક્ટિવ Three.js + GSAP 3D પ્લેટફોર્મ ટૂર",
  },
  heroTitleA: { en: "Every CRM Module.", gu: "દરેક CRM મોડ્યુલ." },
  heroTitleB: { en: "One 3D Universe.", gu: "એક 3D યુનિવર્સ." },
  heroSub: {
    en: "Drag to rotate 360°, click any orbiting node, or scroll through the workflow to understand how Leads, Sales, Projects, HRMS, Credentials Vault, and AI work together.",
    gu: "360° ફેરવવા માઉસથી drag કરો, કોઈ પણ 3D નોડ પર click કરો, અથવા scroll કરીને સમજો કે Leads, Sales, Projects, HRMS, Credentials Vault અને AI કેવી રીતે સાથે કામ કરે છે.",
  },
  dragHint: {
    en: "Drag 360° to orbit · Click any node to zoom & inspect",
    gu: "360° ફેરવવા Drag કરો · વિગત જોવા કોઈ પણ Node પર Click કરો",
  },
  exploreCta: { en: "Explore All Modules", gu: "બધા મોડ્યુલ્સ જુઓ" },
  trialCta: { en: "Start 7-Day Free Trial", gu: "7-દિવસ ફ્રી ટ્રાયલ શરૂ કરો" },
  flowTitle: {
    en: "How Your Business Runs End-to-End",
    gu: "તમારો આખો બિઝનેસ End-to-End કેવી રીતે ચાલે છે",
  },
  flowSub: {
    en: "Scroll-choreographed workflow showing how data flows seamlessly from first inquiry to final payroll & audit.",
    gu: "પહેલી પૂછપરછથી લઈને ફાઇનલ પેમેન્ટ, પ્રોજેક્ટ અને HR પેરોલ સુધી ડેટા આપોઆપ કેવી રીતે આગળ વધે છે.",
  },
  explorerTitle: {
    en: "Interactive 3D Module Explorer",
    gu: "ઇન્ટરેક્ટિવ 3D મોડ્યુલ એક્સપ્લોરર",
  },
  explorerSub: {
    en: "Select a pillar or click any 3D card to inspect step-by-step workflows and UI previews.",
    gu: "કોઈ પણ વિભાગ પસંદ કરો અથવા 3D કાર્ડ પર click કરીને તેના step-by-step કામ અને UI preview જુઓ.",
  },
  allPillars: { en: "All Pillars", gu: "બધા વિભાગ" },
  searchPlaceholder: { en: "Search module (e.g. 2FA, Invoice, Payroll, AI)...", gu: "મોડ્યુલ શોધો (દા.ત. 2FA, Invoice, Payroll, AI)..." },
  inspectBtn: { en: "How It Works →", gu: "કેવી રીતે ચાલે →" },
  whatItDoes: { en: "What It Does", gu: "આ મોડ્યુલ શું કરે છે?" },
  howToUse: { en: "How It Works (3 Steps)", gu: "કેવી રીતે ઉપયોગ કરવો (3 Steps)" },
  keyHighlights: { en: "Key Capabilities & Security", gu: "મુખ્ય સુવિધાઓ અને સુરક્ષા" },
  livePreview: { en: "Interactive UI Snapshot", gu: "UI Preview" },
  spotlightTitle: {
    en: "Built-In Powerhouse Modules",
    gu: "સૌથી શક્તિશાળી બિલ્ટ-ઇન મોડ્યુલ્સ",
  },
  bottomTitle: {
    en: "Ready to run your entire company in one connected CRM?",
    gu: "આખી કંપની એક જ કનેક્ટેડ CRM માં ચલાવવા તૈયાર છો?",
  },
  bottomSub: {
    en: "Launch your workspace with a 7-day free trial or deploy on your own dedicated server.",
    gu: "7-દિવસના ફ્રી ટ્રાયલ સાથે શરૂઆત કરો અથવા તમારા પોતાના અલગ સર્વર પર ચલાવો.",
  },
};

export const CRM_PILLARS: CrmPillar[] = [
  {
    id: "leads-ai",
    orbitIndex: 0,
    colorHex: "#6366f1",
    accentClass: "from-indigo-500 to-violet-600",
    glowClass: "shadow-indigo-500/25 border-indigo-500/40",
    iconName: "Target",
    title: { en: "Leads & AI Outreach", gu: "Leads અને AI ઓટોમેશન" },
    shortLabel: { en: "Leads & AI", gu: "Leads & AI" },
    summary: {
      en: "Capture leads from Meta Ads, Web Forms, WhatsApp & AI Voice Calls straight into a smart Kanban pipeline.",
      gu: "Meta Ads, Web Forms, WhatsApp અને AI વોઇસ કોલથી સીધા Kanban pipeline માં Leads લાવો.",
    },
    orbitPos: [3.8, 1.1, 0.8],
  },
  {
    id: "sales-finance",
    orbitIndex: 1,
    colorHex: "#10b981",
    accentClass: "from-emerald-500 to-teal-600",
    glowClass: "shadow-emerald-500/25 border-emerald-500/40",
    iconName: "IndianRupee",
    title: { en: "Sales, Billing & Purchase", gu: "સેલ્સ, બિલિંગ અને ખરીદી" },
    shortLabel: { en: "Sales & Billing", gu: "Sales & Billing" },
    summary: {
      en: "Complete cycle from Proposals, Estimates & Quotations to GST Invoices, Payments, Credit Notes & Purchase Orders.",
      gu: "Proposals, Quotations થી લઈને GST Invoices, Payments, Credit Notes અને Purchase Orders સુધીનું સંપૂર્ણ ચક્ર.",
    },
    orbitPos: [1.8, -1.4, 3.4],
  },
  {
    id: "projects-ops",
    orbitIndex: 2,
    colorHex: "#06b6d4",
    accentClass: "from-cyan-500 to-blue-600",
    glowClass: "shadow-cyan-500/25 border-cyan-500/40",
    iconName: "FolderKanban",
    title: { en: "Projects, Tasks & Work", gu: "પ્રોજેક્ટ્સ, ટાસ્ક અને વર્ક" },
    shortLabel: { en: "Projects & Ops", gu: "Projects & Ops" },
    summary: {
      en: "Track Projects, Kanban Tasks with live Work Timers, Milestones, Contracts, Meetings & Goal targets.",
      gu: "Projects, live Timer વાળા Tasks, Milestones, Contracts, Meetings અને Goals નું સંપૂર્ણ મેનેજમેન્ટ.",
    },
    orbitPos: [-2.4, 1.5, 3.0],
  },
  {
    id: "hrms",
    orbitIndex: 3,
    colorHex: "#f59e0b",
    accentClass: "from-amber-500 to-orange-600",
    glowClass: "shadow-amber-500/25 border-amber-500/40",
    iconName: "Users",
    title: { en: "Complete HRMS Suite", gu: "સંપૂર્ણ HRMS સિસ્ટમ" },
    shortLabel: { en: "HRMS Suite", gu: "HRMS" },
    summary: {
      en: "Staff Directory, Geo/Face Attendance, Leave Approvals, Shifts, Payroll Settlements, Loans & Sales Targets.",
      gu: "Staff Directory, Geo/Face Attendance, Leave, Shifts, Payroll પગાર અને Sales Targets એક જ જગ્યાએ.",
    },
    orbitPos: [-3.9, -0.9, -0.9],
  },
  {
    id: "security-vault",
    orbitIndex: 4,
    colorHex: "#ec4899",
    accentClass: "from-pink-500 to-rose-600",
    glowClass: "shadow-pink-500/25 border-pink-500/40",
    iconName: "ShieldCheck",
    title: { en: "Credentials Vault & Support", gu: "Credentials વોલ્ટ અને સપોર્ટ" },
    shortLabel: { en: "Vault & Support", gu: "Vault & Support" },
    summary: {
      en: "Encrypted Password, Card & Live 2FA TOTP Vault alongside Helpdesk Support Tickets & Knowledge Base.",
      gu: "Encrypted Passwords, Card Vault, Live 2FA કોડ, Support Tickets અને Knowledge Base.",
    },
    orbitPos: [-1.4, 1.8, -3.5],
  },
  {
    id: "analytics-control",
    orbitIndex: 5,
    colorHex: "#3b82f6",
    accentClass: "from-blue-500 to-indigo-600",
    glowClass: "shadow-blue-500/25 border-blue-500/40",
    iconName: "Server",
    title: { en: "Analytics, Roles & Multi-Server", gu: "રિપોર્ટ્સ, રોલ્સ અને મલ્ટી-સર્વર" },
    shortLabel: { en: "Analytics & Control", gu: "Analytics & Control" },
    summary: {
      en: "Granular Role Permissions, Custom Sidebar Builder, Reports, Audit Logs & Super Admin Multi-Server Control.",
      gu: "બારીક Role Permissions, Sidebar Builder, Reports, Audit Logs અને Super Admin Multi-Server કંટ્રોલ.",
    },
    orbitPos: [2.6, -1.2, -3.0],
  },
];

export const BUSINESS_FLOW_STEPS: Array<{
  step: string;
  iconName: string;
  color: string;
  title: BiText;
  desc: BiText;
}> = [
  {
    step: "01",
    iconName: "Sparkles",
    color: "text-indigo-400 border-indigo-500/40 bg-indigo-500/10",
    title: { en: "Capture & Qualify", gu: "Lead આવે અને Qualify થાય" },
    desc: {
      en: "Meta Ads, Web Forms, WhatsApp & AI Voice Agent automatically create leads & assign sales reps.",
      gu: "Meta Ads, Web Forms, WhatsApp અને AI કોલથી Leads આપોઆપ બને અને સ્ટાફને assign થાય.",
    },
  },
  {
    step: "02",
    iconName: "FileCheck2",
    color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
    title: { en: "Quote & Convert", gu: "Quotation અને Customer કન્વર્ટ" },
    desc: {
      en: "Send Proposals or Margin-Approved Quotations; convert accepted leads into Clients in one click.",
      gu: "Proposals કે Quotation મોકલો, અને મંજૂર થયેલ Lead ને એક click માં Client બનાવો.",
    },
  },
  {
    step: "03",
    iconName: "FolderKanban",
    color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/10",
    title: { en: "Execute & Track Time", gu: "પ્રોજેક્ટ અને Task Timer" },
    desc: {
      en: "Spin up Projects, assign Tasks with live work timers, share encrypted Credentials safely with team.",
      gu: "Project બનાવો, Live Timer સાથે Tasks આપો અને ટીમને સુરક્ષિત Credentials share કરો.",
    },
  },
  {
    step: "04",
    iconName: "Receipt",
    color: "text-amber-400 border-amber-500/40 bg-amber-500/10",
    title: { en: "Bill & Collect", gu: "Invoice અને Payment કલેક્શન" },
    desc: {
      en: "Generate GST/IGST Invoices, record Payments, issue Credit Notes, and manage Vendor Purchase Orders.",
      gu: "GST Invoices બનાવો, Payments નોંધો, Credit Notes અને Purchase Orders ટ્રેક કરો.",
    },
  },
  {
    step: "05",
    iconName: "TrendingUp",
    color: "text-pink-400 border-pink-500/40 bg-pink-500/10",
    title: { en: "HRMS & Multi-Server Control", gu: "HRMS પેરોલ અને સુપર એડમિન" },
    desc: {
      en: "Auto-calculate staff Attendance, Payroll & Incentives while monitoring all servers from one dashboard.",
      gu: "Attendance, Payroll અને Incentives સાથે Super Admin થી બધા સર્વર એક સાથે મોનિટર કરો.",
    },
  },
];

export const CRM_MODULES: CrmModuleSpec[] = [
  // Pillar 1: Leads & AI Outreach
  {
    id: "leads-pipeline",
    pillarId: "leads-ai",
    iconName: "Target",
    badge: { en: "Core CRM", gu: "મુખ્ય CRM" },
    name: { en: "Leads & Kanban Pipeline", gu: "Leads અને Kanban પાઇપલાઇન" },
    tagline: {
      en: "Capture, score, follow up & convert every prospect",
      gu: "દરેક લીડને ટ્રેક, ફોલો-અપ અને કન્વર્ટ કરો",
    },
    whatItDoes: {
      en: "Centralizes every incoming prospect in list & drag-drop Kanban boards with custom statuses, sources, campaign tags, duplicate detection, and follow-up reminders.",
      gu: "દરેક લીડને List અને drag-drop Kanban board માં સાચવે છે — કસ્ટમ સ્ટેટસ, સોર્સ, ડુપ્લિકેટ ચેક અને ફોલો-અપ રિમાઇન્ડર સાથે.",
    },
    howItWorks: [
      { en: "Add manually, import via Excel, or auto-capture from Meta Ads & Web Forms.", gu: "મેન્યુઅલી, Excel Import થી કે Meta Ads / Web Forms થી સીધા Leads લાવો." },
      { en: "Assign to staff, set follow-up dates & move cards across pipeline stages.", gu: "સ્ટાફને assign કરો, follow-up તારીખ મૂકો અને Kanban stage બદલો." },
      { en: "Convert won leads into full Customers with complete history preserved.", gu: "ડીલ ફાઇનલ થતા જ લીડને એક click માં Customer બનાવો." },
    ],
    highlights: [
      { en: "Meta Lead Ads & Web-to-Lead auto-sync", gu: "Meta Lead Ads અને Web Form ઓટો-સિંક" },
      { en: "Automated follow-up & reminder alerts", gu: "ઓટો ફોલો-અપ અને રિમાઇન્ડર એલર્ટ્સ" },
      { en: "Excel bulk import with duplicate detection", gu: "ડુપ્લિકેટ ચેક સાથે Excel બલ્ક ઇમ્પોર્ટ" },
    ],
    previewMock: {
      title: { en: "Leads Pipeline Snapshot", gu: "Leads પાઇપલાઇન ઝલક" },
      rows: [
        { label: { en: "New Inquiries (Meta Ads)", gu: "નવી પૂછપરછ (Meta Ads)" }, value: { en: "48 Leads", gu: "48 લીડ્સ" }, tone: "blue" },
        { label: { en: "Follow-up Today", gu: "આજના ફોલો-અપ" }, value: { en: "14 Scheduled", gu: "14 બાકી" }, tone: "amber" },
        { label: { en: "Converted Customers", gu: "Customer બનેલા" }, value: { en: "19 Won · ₹8.4L", gu: "19 Won · ₹8.4L" }, tone: "green" },
      ],
    },
  },
  {
    id: "ai-calling-whatsapp",
    pillarId: "leads-ai",
    iconName: "PhoneCall",
    badge: { en: "AI & Messaging", gu: "AI અને WhatsApp" },
    name: { en: "AI Calling Agent & WhatsApp", gu: "AI કોલિંગ એજન્ટ અને WhatsApp" },
    tagline: {
      en: "Automated voice calls, call transcripts & WhatsApp campaigns",
      gu: "ઓટોમેટેડ વોઇસ કોલ્સ, ટ્રાન્સક્રિપ્ટ અને WhatsApp કેમ્પેઇન",
    },
    whatItDoes: {
      en: "Connects Exotel/AI Voice Agents for automated outbound calls, appointment bookings & call summaries, paired with two-way WhatsApp Inbox & conditional campaign templates.",
      gu: "ઓટોમેટેડ AI વોઇસ કોલ્સ, બુકિંગ, કોલ રેકોર્ડિંગ સમરી તેમજ WhatsApp Inbox અને ટેમ્પ્લેટ કેમ્પેઇન્સ સીધા CRM માં ચલાવે છે.",
    },
    howItWorks: [
      { en: "Configure your WhatsApp Cloud API or AI Voice Agent script in Setup.", gu: "Setup માં WhatsApp API અથવા AI Voice Agent સ્ક્રિપ્ટ સેટ કરો." },
      { en: "Trigger bulk WhatsApp campaigns or AI follow-up calls directly from Leads.", gu: "Leads પરથી જ સીધા WhatsApp કેમ્પેઇન કે AI કોલ શરૂ કરો." },
      { en: "Read live call transcripts, sentiment summaries & reply in WhatsApp Inbox.", gu: "કોલની ટ્રાન્સક્રિપ્ટ અને સમરી જુઓ અને WhatsApp Inbox માં જવાબ આપો." },
    ],
    highlights: [
      { en: "AI Call Transcripts & Smart Summaries", gu: "AI કોલ ટ્રાન્સક્રિપ્ટ અને સ્માર્ટ સમરી" },
      { en: "Voice-booked appointments synced to Calendar", gu: "વોઇસથી બુક થયેલ એપોઇન્ટમેન્ટ સીધી કેલેન્ડરમાં" },
      { en: "WhatsApp lead auto-capture & opt-out control", gu: "WhatsApp થી ઓટો લીડ કેપ્ચર" },
    ],
    previewMock: {
      title: { en: "Omnichannel Activity", gu: "AI અને WhatsApp એક્ટિવિટી" },
      rows: [
        { label: { en: "AI Voice Qualification", gu: "AI વોઇસ કોલ્સ" }, value: { en: "124 Completed · 92% Synced", gu: "124 પૂર્ણ · 92% સિંક" }, tone: "purple" },
        { label: { en: "WhatsApp Campaign", gu: "WhatsApp કેમ્પેઇન" }, value: { en: "86% Read Rate", gu: "86% વાંચેલ" }, tone: "green" },
        { label: { en: "Live Inbox Queue", gu: "લાઇવ ઇનબોક્સ" }, value: { en: "6 Unread Chats", gu: "6 નવા મેસેજ" }, tone: "blue" },
      ],
    },
  },
  {
    id: "customers-crm",
    pillarId: "leads-ai",
    iconName: "Building2",
    badge: { en: "Accounts", gu: "ક્લાયન્ટ્સ" },
    name: { en: "Customers, Contacts & Portal", gu: "Customers, Contacts અને ક્લાયન્ટ પોર્ટલ" },
    tagline: {
      en: "360° client directory with dedicated Client Portal login",
      gu: "દરેક ગ્રાહકનો સંપૂર્ણ રેકોર્ડ અને અલગ Client Portal",
    },
    whatItDoes: {
      en: "Stores company GST/VAT details, billing & shipping addresses, multiple contacts, files, notes, reminders, and gives clients their own login portal for invoices & tickets.",
      gu: "કંપનીની GST/VAT વિગતો, બિલિંગ એડ્રેસ, મલ્ટીપલ કોન્ટેક્ટ્સ, ફાઇલો સાચવે છે અને ગ્રાહકને પોતાનું અલગ પોર્ટલ લોગિન આપે છે.",
    },
    howItWorks: [
      { en: "Create or convert a Customer with GST, address, groups & primary contacts.", gu: "GST, એડ્રેસ અને કોન્ટેક્ટ સાથે નવો Customer ઉમેરો અથવા કન્વર્ટ કરો." },
      { en: "Track every Proposal, Project, Invoice, Payment & Vault credential in one view.", gu: "એક જ પેજમાં તે ગ્રાહકના બધા પ્રોજેક્ટ, બિલ અને Vault પાસવર્ડ જુઓ." },
      { en: "Enable Client Portal so customers can view invoices, contracts & raise tickets.", gu: "Client Portal ચાલુ કરો જેથી ગ્રાહક પોતે બિલ અને ટિકિટ જોઈ શકે." },
    ],
    highlights: [
      { en: "Per-customer Vault, Files, Notes & Activity tab", gu: "દરેક ગ્રાહક માટે Vault, Files અને Notes ટેબ" },
      { en: "Dedicated /client/login self-service portal", gu: "ગ્રાહકો માટે અલગ સેલ્ફ-સર્વિસ પોર્ટલ" },
      { en: "Customer groups & salesperson mapping", gu: "ગ્રાહક ગ્રુપ અને સેલ્સપર્સન લિંકિંગ" },
    ],
    previewMock: {
      title: { en: "Customer 360° Profile", gu: "ગ્રાહક 360° પ્રોફાઇલ" },
      rows: [
        { label: { en: "Active Client Accounts", gu: "સક્રિય ગ્રાહકો" }, value: { en: "312 Companies", gu: "312 કંપનીઓ" }, tone: "blue" },
        { label: { en: "Total Contacts", gu: "કુલ કોન્ટેક્ટ્સ" }, value: { en: "540 Contacts", gu: "540 સંપર્કો" }, tone: "purple" },
        { label: { en: "Portal Access Enabled", gu: "પોર્ટલ એક્સેસ" }, value: { en: "Active", gu: "ચાલુ" }, tone: "green" },
      ],
    },
  },

  // Pillar 2: Sales & Billing
  {
    id: "proposals-quotations",
    pillarId: "sales-finance",
    iconName: "FileText",
    badge: { en: "Pre-Sales", gu: "પ્રી-સેલ્સ" },
    name: { en: "Proposals, Estimates & Quotations", gu: "Proposals, Estimates અને Quotations" },
    tagline: {
      en: "Approval-ready quotes with HSN, GST & PDF letterhead export",
      gu: "Approval, HSN, GST અને PDF સાથે પ્રોફેશનલ ક્વોટેશન",
    },
    whatItDoes: {
      en: "Lets teams build itemized Proposals, Estimates & Quotations with HSN/units, freight, GST/IGST rules, maker-approver margin checks, and one-click Invoice conversion.",
      gu: "HSN, યુનિટ્સ, GST/IGST અને maker-approver મંજૂરી સાથે Proposals, Estimates અને Quotations બનાવી એક click માં Invoice માં બદલી શકાય છે.",
    },
    howItWorks: [
      { en: "Pick a Lead or Customer and add line items from your Item Master.", gu: "Lead કે Customer પસંદ કરી Item Master માંથી આઇટમ્સ ઉમેરો." },
      { en: "Submit for internal Quotation Approval if margin rules require sign-off.", gu: "જરૂર હોય તો Manager Approval માટે મોકલો અને PDF ડાઉનલોડ કરો." },
      { en: "Once accepted, convert directly into an Invoice or Proforma.", gu: "ગ્રાહક મંજૂર કરે એટલે સીધું Invoice કે Proforma બનાવો." },
    ],
    highlights: [
      { en: "Maker-Checker Quotation Approval workflow", gu: "ક્વોટેશન એપ્રુવલ (Maker-Approver) સિસ્ટમ" },
      { en: "Custom Estimate Request public forms", gu: "પબ્લિક Estimate Request ફોર્મ્સ" },
      { en: "Brand-ready PDF generation", gu: "કંપનીના લોગો સાથે રેડી PDF" },
    ],
    previewMock: {
      title: { en: "Quote Lifecycle", gu: "ક્વોટેશન સ્ટેટસ" },
      rows: [
        { label: { en: "QT-2026-041 · Margin Check", gu: "QT-2026-041 · મંજૂરી" }, value: { en: "Approved (24%)", gu: "મંજૂર (24%)" }, tone: "green" },
        { label: { en: "EST-108 · Pending Client", gu: "EST-108 · ગ્રાહક પાસે" }, value: { en: "₹1,45,000", gu: "₹1,45,000" }, tone: "amber" },
        { label: { en: "Conversion Rate", gu: "કન્વર્ઝન રેટ" }, value: { en: "64% Accepted", gu: "64% સ્વીકારાયેલ" }, tone: "blue" },
      ],
    },
  },
  {
    id: "invoices-payments",
    pillarId: "sales-finance",
    iconName: "IndianRupee",
    badge: { en: "Billing", gu: "બિલિંગ" },
    name: { en: "Invoices, Payments & Credit Notes", gu: "Invoices, Payments અને Credit Notes" },
    tagline: {
      en: "Complete accounts receivable with tax breakdowns & tracking",
      gu: "GST, પાર્ટ-પેમેન્ટ અને બાકી ઉઘરાણીનો સંપૂર્ણ હિસાબ",
    },
    whatItDoes: {
      en: "Generates Proforma & Tax Invoices with CGST/SGST/IGST, tracks partial & full Payments across bank/cash modes, handles Credit Notes, and flags overdue bills.",
      gu: "CGST/SGST/IGST સાથે ટેક્સ અને પ્રોફોર્મા બિલ બનાવે છે, પાર્ટ પેમેન્ટ્સ, Credit Notes નોંધે છે અને બાકી બિલની યાદ અપાવે છે.",
    },
    howItWorks: [
      { en: "Create an Invoice directly or from an Estimate / Project.", gu: "નવું Invoice બનાવો અથવા Estimate / Project પરથી બનાવો." },
      { en: "Send branded PDF to client and record incoming partial or full payments.", gu: "ગ્રાહકને PDF મોકલો અને આવેલા પેમેન્ટ્સની એન્ટ્રી કરો." },
      { en: "Monitor Paid, Unpaid, Partially Paid & Overdue totals live on Dashboard.", gu: "Paid, Unpaid અને Overdue રકમ ડેશબોર્ડ પર લાઇવ જુઓ." },
    ],
    highlights: [
      { en: "Auto CGST / SGST / IGST & Freight tax", gu: "ઓટો CGST / SGST / IGST ગણતરી" },
      { en: "Partial payment ledger & Credit Note apply", gu: "પાર્ટ પેમેન્ટ અને Credit Note એડજસ્ટમેન્ટ" },
      { en: "Recurring Subscriptions & bank details print", gu: "Recurring બિલ અને બેંક વિગતો સાથે પ્રિન્ટ" },
    ],
    previewMock: {
      title: { en: "Receivables Summary", gu: "બિલિંગ અને ઉઘરાણી" },
      rows: [
        { label: { en: "Total Invoiced (Month)", gu: "આ મહિનાના બિલ" }, value: { en: "₹14,20,000", gu: "₹14,20,000" }, tone: "blue" },
        { label: { en: "Payments Collected", gu: "મળેલ રકમ" }, value: { en: "₹11,85,000", gu: "₹11,85,000" }, tone: "green" },
        { label: { en: "Overdue Invoices", gu: "મુદત વીતેલ બિલ" }, value: { en: "3 Invoices · ₹92K", gu: "3 બિલ · ₹92K" }, tone: "red" },
      ],
    },
  },
  {
    id: "purchases-expenses",
    pillarId: "sales-finance",
    iconName: "ShoppingBag",
    badge: { en: "Procurement", gu: "ખરીદી અને ખર્ચ" },
    name: { en: "Purchase Orders, Vendors & Expenses", gu: "Purchase Orders, Vendors અને Expenses" },
    tagline: {
      en: "Procurement price master, vendor POs & expense tracking",
      gu: "વેન્ડર મેનેજમેન્ટ, PO માર્જિન ચેક અને ખર્ચનો હિસાબ",
    },
    whatItDoes: {
      en: "Manages Vendors, Item/Price Masters, Purchase/Sales POs with procurement types (Manufacturing, Job Work, Ready to Use), margin approval, and billable Expenses.",
      gu: "Vendors, Price Master, Purchase/Sales PO, પ્રોક્યોરમેન્ટ પ્રકારો, માર્જિન એપ્રુવલ અને બિલેબલ Expenses નું સંચાલન કરે છે.",
    },
    howItWorks: [
      { en: "Maintain Vendor price lists & procurement types inside PO Settings.", gu: "Vendors અને Item Price Master સેટ કરો." },
      { en: "Issue Purchase Orders with automatic margin & cost calculation.", gu: "માર્જિન ગણતરી સાથે Purchase Order બનાવો અને મંજૂર કરો." },
      { en: "Log project or general Expenses and mark billable expenses to invoice clients.", gu: "ખર્ચની એન્ટ્રી કરો અને બિલેબલ ખર્ચ ગ્રાહકના બિલમાં ઉમેરો." },
    ],
    highlights: [
      { en: "Vendor Price List CSV/Excel import", gu: "વેન્ડર પ્રાઇસ લિસ્ટ બલ્ક ઇમ્પોર્ટ" },
      { en: "Margin threshold approval workflow", gu: "માર્જિન મર્યાદા મુજબ એપ્રુવલ" },
      { en: "Billable expense-to-invoice linking", gu: "ખર્ચને સીધું Invoice સાથે જોડવાની સુવિધા" },
    ],
    previewMock: {
      title: { en: "Procurement & Spend", gu: "ખરીદી અને ખર્ચ" },
      rows: [
        { label: { en: "Active Purchase Orders", gu: "ચાલુ Purchase Orders" }, value: { en: "18 POs", gu: "18 ઓર્ડર" }, tone: "blue" },
        { label: { en: "Price Master Items", gu: "પ્રાઇસ માસ્ટર" }, value: { en: "420 SKUs", gu: "420 આઇટમ્સ" }, tone: "purple" },
        { label: { en: "Monthly Expenses", gu: "માસિક ખર્ચ" }, value: { en: "₹1,64,500", gu: "₹1,64,500" }, tone: "amber" },
      ],
    },
  },

  // Pillar 3: Projects & Operations
  {
    id: "projects-tasks",
    pillarId: "projects-ops",
    iconName: "FolderKanban",
    badge: { en: "Execution", gu: "કામકાજ" },
    name: { en: "Projects, Tasks & Live Timers", gu: "Projects, Tasks અને લાઇવ ટાઇમર" },
    tagline: {
      en: "Milestones, discussions, checklists & automatic time tracking",
      gu: "માઇલસ્ટોન, ચેકલિસ્ટ અને ઓટોમેટિક વર્ક ટાઇમર",
    },
    whatItDoes: {
      en: "Runs client or internal Projects with milestones, team discussions, task checklists, attachments, and integrated top-bar Work & Task Timers.",
      gu: "પ્રોજેક્ટના Milestones, ચર્ચાઓ, ટાસ્ક ચેકલિસ્ટ, ફાઇલ એટેચમેન્ટ અને ટોપ-બાર Live Work/Task Timer સાથે કામ ટ્રેક કરે છે.",
    },
    howItWorks: [
      { en: "Create a Project linked to a Client and assign team members & deadlines.", gu: "Client સાથે Project બનાવો અને ટીમ તથા ડેડલાઇન નક્કી કરો." },
      { en: "Break work into Tasks with priority, checklists & followers; start task timers.", gu: "Tasks બનાવો, assignees મૂકો અને Live Timer ચાલુ કરો." },
      { en: "Completion automatically stops timers and rolls progress into Time Tracking.", gu: "Task Complete થતા જ timer બંધ થાય અને વર્ક રિપોર્ટમાં સમય ઉમેરાય." },
    ],
    highlights: [
      { en: "Auto-start Work Timer & Task Timer sync", gu: "લોગિન પર ઓટો વર્ક ટાઇમર અને ટાસ્ક સિંક" },
      { en: "Task Kanban, Checklists & File Zip download", gu: "Kanban વ્યૂ, ચેકલિસ્ટ અને ફાઇલ Zip ડાઉનલોડ" },
      { en: "Project Credentials & Discussions tabs", gu: "Project ની અંદર જ Credentials અને ચર્ચા ટેબ" },
    ],
    previewMock: {
      title: { en: "Operations Board", gu: "પ્રોજેક્ટ અને ટાસ્ક સ્ટેટસ" },
      rows: [
        { label: { en: "Active Projects", gu: "ચાલુ પ્રોજેક્ટ્સ" }, value: { en: "24 Running", gu: "24 ચાલુ" }, tone: "blue" },
        { label: { en: "Tasks In Progress", gu: "ચાલુ ટાસ્ક" }, value: { en: "63 Open · 5 Due Today", gu: "63 બાકી · 5 આજના" }, tone: "amber" },
        { label: { en: "Logged Hours (Week)", gu: "આ અઠવાડિયાના કલાકો" }, value: { en: "312h 40m", gu: "312 કલાક 40 મિનિટ" }, tone: "green" },
      ],
    },
  },
  {
    id: "contracts-meetings",
    pillarId: "projects-ops",
    iconName: "Video",
    badge: { en: "Collaboration", gu: "મીટિંગ્સ" },
    name: { en: "Contracts, Video Meetings & Goals", gu: "Contracts, વિડિયો મીટિંગ્સ અને Goals" },
    tagline: {
      en: "Built-in Jitsi/WebRTC meeting rooms, AI scribe & goal tracking",
      gu: "બિલ્ટ-ઇન વિડિયો મીટિંગ રૂમ, AI નોટ્સ અને ટાર્ગેટ ટ્રેકિંગ",
    },
    whatItDoes: {
      en: "Hosts in-app video Meetings with transcript summaries, manages renewable Contracts, unified Calendar events, and monitors company Goals with automated alerts.",
      gu: "એપની અંદર જ વિડિયો મીટિંગ અને AI મિનિટ્સ, કોન્ટ્રાક્ટ રિન્યુઅલ, કેલેન્ડર અને કંપનીના Goals ટ્રેક કરે છે.",
    },
    howItWorks: [
      { en: "Schedule a Meeting on Calendar and invite staff or clients with one room link.", gu: "Calendar માં Meeting સેટ કરી ટીમ કે ગ્રાહકને લિંક મોકલો." },
      { en: "Track signed Contracts with expiry alerts & store revenue/lead Goals.", gu: "Contracts ની expiry અને revenue Goals સેટ કરો." },
      { en: "Review AI meeting action items & daily team Work Reports.", gu: "મીટિંગની AI સમરી અને દૈનિક Work Reports ચેક કરો." },
    ],
    highlights: [
      { en: "In-app Video Meetings + AI Meeting Scribe", gu: "એપમાં જ વિડિયો મીટિંગ અને AI નોટ્સ" },
      { en: "Internal Team Chat & WebRTC Calling", gu: "ટીમ ચેટ અને ઇન્ટરનલ કોલિંગ" },
      { en: "Contract expiry tracking & Goal progress bars", gu: "કોન્ટ્રાક્ટ રિન્યુઅલ અને Goal પ્રોગ્રેસ" },
    ],
    previewMock: {
      title: { en: "Collaboration Hub", gu: "મીટિંગ અને કોન્ટ્રાક્ટ્સ" },
      rows: [
        { label: { en: "Today's Meetings", gu: "આજની મીટિંગ્સ" }, value: { en: "4 Rooms · AI Scribe On", gu: "4 મીટિંગ · AI સમરી ચાલુ" }, tone: "purple" },
        { label: { en: "Active Contracts", gu: "સક્રિય કોન્ટ્રાક્ટ" }, value: { en: "29 Signed", gu: "29 સાઇન કરેલ" }, tone: "green" },
        { label: { en: "Q4 Revenue Goal", gu: "ક્વાર્ટર ટાર્ગેટ" }, value: { en: "82% Achieved", gu: "82% પૂર્ણ" }, tone: "blue" },
      ],
    },
  },

  // Pillar 4: HRMS
  {
    id: "hrms-attendance",
    pillarId: "hrms",
    iconName: "ScanFace",
    badge: { en: "HRMS", gu: "HRMS" },
    name: { en: "Staff, Geo/Face Attendance & Shifts", gu: "Staff, Geo/Face Attendance અને Shifts" },
    tagline: {
      en: "Selfie & kiosk face attendance with geofence & branch shifts",
      gu: "સેલ્ફી/કિઓસ્ક Face Attendance, GPS Geofence અને શિફ્ટ્સ",
    },
    whatItDoes: {
      en: "Synchronizes CRM Staff & HRMS Employees across branches and shifts, capturing punch-in/out via GPS Geofence or AI Face Recognition kiosk (`BOT Lens`).",
      gu: "બ્રાન્ચ અને શિફ્ટ મુજબ કર્મચારીઓની હાજરી GPS Geofence અથવા AI Face Recognition દ્વારા નોંધે છે.",
    },
    howItWorks: [
      { en: "Add employees in HRMS or Setup Staff with branch, shift & salary template.", gu: "કર્મચારીની બ્રાન્ચ, શિફ્ટ અને સેલેરી ટેમ્પ્લેટ સેટ કરો." },
      { en: "Staff punch in via Mobile Selfie or Office Face Kiosk inside allowed geofence.", gu: "સ્ટાફ મોબાઇલ સેલ્ફી કે ઓફિસ Face Kiosk થી પંચ કરે." },
      { en: "Late marks, overtime, holidays & missed punch alerts auto-sync for payroll.", gu: "મોડા પડવું, ઓવરટાઇમ અને રજાઓ આપોઆપ પગાર માટે ગણાય." },
    ],
    highlights: [
      { en: "AI Face Recognition (face-api) kiosk & selfie check", gu: "AI ફેસ રેકગ્નિશન હાજરી" },
      { en: "GPS Geofence & location accuracy verification", gu: "GPS લોકેશન અને જીઓફેન્સ સુરક્ષા" },
      { en: "Automated auto-close punch & daily HR alerts cron", gu: "રોજિંદા ઓટો-પંચ અને HR એલર્ટ્સ" },
    ],
    previewMock: {
      title: { en: "Today's Attendance", gu: "આજની હાજરી" },
      rows: [
        { label: { en: "Present Today (Face + Geo)", gu: "આજે હાજર સ્ટાફ" }, value: { en: "46 / 50 Staff", gu: "46 / 50 કર્મચારી" }, tone: "green" },
        { label: { en: "On Approved Leave", gu: "મંજૂર રજા પર" }, value: { en: "3 Employees", gu: "3 કર્મચારી" }, tone: "amber" },
        { label: { en: "Branches & Shifts", gu: "બ્રાન્ચ અને શિફ્ટ" }, value: { en: "3 Branches Active", gu: "3 બ્રાન્ચ ચાલુ" }, tone: "blue" },
      ],
    },
  },
  {
    id: "hrms-payroll",
    pillarId: "hrms",
    iconName: "Wallet",
    badge: { en: "Payroll", gu: "પગાર અને ટાર્ગેટ" },
    name: { en: "Leaves, Payroll, Loans & Targets", gu: "રજા, પગાર (Payroll), લોન અને ટાર્ગેટ" },
    tagline: {
      en: "One-click monthly salary settlement with advances & incentives",
      gu: "એડવાન્સ, લોન અને ઇન્સેન્ટિવ સાથે એક ક્લિકમાં પગાર હિસાબ",
    },
    whatItDoes: {
      en: "Handles leave requests, salary templates, advance/loan EMI deductions, salesperson incentive slabs, monthly payroll runs, bank summary exports & payslips.",
      gu: "રજાની મંજૂરી, સેલેરી ટેમ્પ્લેટ, એડવાન્સ/લોન કપાત, સેલ્સ ઇન્સેન્ટિવ અને બેંક પેમેન્ટ સમરી સાથે મહિનાનો પગાર તૈયાર કરે છે.",
    },
    howItWorks: [
      { en: "Set Salary Templates, Leave policies & Sales Incentive rules per role.", gu: "સેલેરી સ્ટ્રક્ચર, રજાના નિયમો અને ઇન્સેન્ટિવ સ્લેબ સેટ કરો." },
      { en: "Approve staff leaves, advances & expense claims during the month.", gu: "મહિના દરમિયાન રજા, એડવાન્સ અને ખર્ચ મંજૂર કરો." },
      { en: "Generate Monthly Payroll Settlement Ledger & bank transfer summary.", gu: "મહિનાના અંતે એક click માં Salary Ledger અને બેંક સમરી બનાવો." },
    ],
    highlights: [
      { en: "Advance salary & loan deduction caps", gu: "એડવાન્સ અને લોન EMI આપોઆપ કપાત" },
      { en: "Salesperson target & incentive rules", gu: "સેલ્સ ટાર્ગેટ અને ઇન્સેન્ટિવ ગણતરી" },
      { en: "Dedicated HRMS Self-Service employee view", gu: "કર્મચારી માટે અલગ Self-Service પોર્ટલ" },
    ],
    previewMock: {
      title: { en: "Payroll Settlement Run", gu: "માસિક પગાર હિસાબ" },
      rows: [
        { label: { en: "Monthly Net Payable", gu: "કુલ ચૂકવવાપાત્ર પગાર" }, value: { en: "₹18,40,000", gu: "₹18,40,000" }, tone: "blue" },
        { label: { en: "Incentives Earned", gu: "સેલ્સ ઇન્સેન્ટિવ" }, value: { en: "+₹1,15,000", gu: "+₹1,15,000" }, tone: "green" },
        { label: { en: "Bank Settlement Export", gu: "બેંક ટ્રાન્સફર ફાઇલ" }, value: { en: "Ready (NEFT/CSV)", gu: "તૈયાર (NEFT/CSV)" }, tone: "purple" },
      ],
    },
  },

  // Pillar 5: Credentials Vault & Support
  {
    id: "credentials-vault",
    pillarId: "security-vault",
    iconName: "KeyRound",
    badge: { en: "Encrypted Vault", gu: "એન્ક્રિપ્ટેડ વોલ્ટ" },
    name: { en: "Credentials, Card & 2FA Vault", gu: "Credentials, કાર્ડ અને 2FA વોલ્ટ" },
    tagline: {
      en: "AES-256-GCM encrypted passwords, cards, live 2FA codes & audit log",
      gu: "સંપૂર્ણ સુરક્ષિત પાસવર્ડ, કાર્ડ, લાઇવ 2FA કોડ અને હિસ્ટ્રી",
    },
    whatItDoes: {
      en: "Stores company, client & project logins, debit/credit cards, live 30s 2FA TOTP codes, and up to 5 encrypted files (1 MB each) with 30s auto-hide reveal & full audit history.",
      gu: "કંપની, ગ્રાહક અને પ્રોજેક્ટના પાસવર્ડ, કાર્ડ ડિટેલ્સ, દર 30 સેકન્ડે બદલાતા 2FA કોડ અને encrypted ફાઇલો પૂર્ણ ઓડિટ હિસ્ટ્રી સાથે સાચવે છે.",
    },
    howItWorks: [
      { en: "Add from Utilities → Credentials, Customer → Vault, or Project → Credentials.", gu: "Credentials, Customer Vault અથવા Project માંથી નવું એકાઉન્ટ ઉમેરો." },
      { en: "Choose Who Can See (Everyone, Admins only, Selected staff, Only me) & 2FA key.", gu: "કોણ જોઈ શકે તે નક્કી કરો અને 2FA setup key અથવા કાર્ડ વિગતો ભરો." },
      { en: "Authorized staff click 👁 (auto-hides in 30s) or 🛡️ for live 6-digit 2FA codes.", gu: "સ્ટાફ 👁 થી પાસવર્ડ (30s માં છુપાઈ જાય) કે 🛡️ થી લાઇવ 2FA કોડ વાપરી શકે." },
    ],
    highlights: [
      { en: "Built-in Google Authenticator (6-digit TOTP)", gu: "બિલ્ટ-ઇન 6-આંકડાનો Live 2FA કોડ" },
      { en: "Last 10 old passwords recovery + 9:30 AM expiry alerts", gu: "છેલ્લા 10 જૂના પાસવર્ડ + બદલવાના એલર્ટ" },
      { en: "Encrypted files + Excel Import & Admin-only Export", gu: "Encrypted ફાઇલો અને Admin Excel Export" },
    ],
    previewMock: {
      title: { en: "Credentials Vault Entry", gu: "વોલ્ટ સુરક્ષા ઉદાહરણ" },
      rows: [
        { label: { en: "ABC Client · cPanel", gu: "ABC Client · cPanel" }, value: { en: "•••••••• (30s View)", gu: "•••••••• (30s વ્યૂ)" }, tone: "blue" },
        { label: { en: "Live 2FA Code (TOTP)", gu: "લાઇવ 2FA કોડ" }, value: { en: "🛡️ 482 910 · 22s", gu: "🛡️ 482 910 · 22s" }, tone: "green" },
        { label: { en: "Corporate Card", gu: "કંપની કાર્ડ" }, value: { en: "Visa •••• 1111 · 08/30", gu: "Visa •••• 1111 · 08/30" }, tone: "purple" },
      ],
    },
  },
  {
    id: "support-kb",
    pillarId: "security-vault",
    iconName: "LifeBuoy",
    badge: { en: "Helpdesk", gu: "સપોર્ટ" },
    name: { en: "Support Tickets & Knowledge Base", gu: "Support Tickets અને Knowledge Base" },
    tagline: {
      en: "Multi-department ticketing with predefined replies & self-help KB",
      gu: "વિભાગ મુજબ ટિકિટ સિસ્ટમ અને સેલ્ફ-હેલ્પ નોલેજ બેઝ",
    },
    whatItDoes: {
      en: "Organizes client support tickets by department, priority & status with email piping, predefined canned replies, spam filters, plus internal & public Knowledge Base articles.",
      gu: "ગ્રાહકોની ટિકિટને ડિપાર્ટમેન્ટ અને પ્રાયોરિટી મુજબ મેનેજ કરે છે — રેડી જવાબો, સ્પામ ફિલ્ટર અને Knowledge Base આર્ટિકલ્સ સાથે.",
    },
    howItWorks: [
      { en: "Clients raise tickets from their Portal or support email.", gu: "ગ્રાહક પોર્ટલ કે ઇમેઇલ દ્વારા સપોર્ટ ટિકિટ બનાવે." },
      { en: "Agents filter by status/priority & reply rapidly using Predefined Replies.", gu: "ટીમ પ્રાયોરિટી મુજબ Predefined Replies વાપરી ઝડપી જવાબ આપે." },
      { en: "Publish common solutions in Knowledge Base & FAQ to reduce repeat tickets.", gu: "વારંવાર પૂછાતા પ્રશ્નોના જવાબ Knowledge Base અને FAQ માં મૂકો." },
    ],
    highlights: [
      { en: "Department, Priority & Custom Ticket Statuses", gu: "ડિપાર્ટમેન્ટ અને કસ્ટમ ટિકિટ સ્ટેટસ" },
      { en: "Spam filters & Email-to-Ticket pipe logs", gu: "સ્પામ ફિલ્ટર અને ઇમેઇલ-ટુ-ટિકિટ લોગ્સ" },
      { en: "Staff-only vs Public Knowledge Base articles", gu: "સ્ટાફ અને પબ્લિક માટે અલગ KB આર્ટિકલ્સ" },
    ],
    previewMock: {
      title: { en: "Support Desk Status", gu: "સપોર્ટ ડેસ્ક સ્ટેટસ" },
      rows: [
        { label: { en: "Open Tickets", gu: "ખુલ્લી ટિકિટ્સ" }, value: { en: "11 Active · 2 Urgent", gu: "11 ચાલુ · 2 અર્જન્ટ" }, tone: "amber" },
        { label: { en: "Avg. First Response", gu: "સરેરાશ જવાબ સમય" }, value: { en: "18 mins", gu: "18 મિનિટ" }, tone: "green" },
        { label: { en: "KB Articles Published", gu: "KB આર્ટિકલ્સ" }, value: { en: "64 Guides", gu: "64 ગાઇડ્સ" }, tone: "blue" },
      ],
    },
  },

  // Pillar 6: Analytics, Roles & Multi-Server
  {
    id: "roles-setup",
    pillarId: "analytics-control",
    iconName: "SlidersHorizontal",
    badge: { en: "Control", gu: "કંટ્રોલ" },
    name: { en: "Roles, Custom Sidebar & Setup", gu: "Roles, કસ્ટમ Sidebar અને Setup" },
    tagline: {
      en: "Fine-grained module permissions, custom menus & branding",
      gu: "બારીક રોલ પરમિશન, ડ્રેગ-ડ્રોપ Sidebar અને કંપની બ્રાન્ડિંગ",
    },
    whatItDoes: {
      en: "Controls exact View (Own/Global), Create, Edit & Delete access per Role, lets tenants reorder/lock Sidebar items per company, and configures taxes, currencies & email templates.",
      gu: "દરેક રોલ માટે View, Create, Edit, Delete પરમિશન નક્કી કરે છે, કંપની મુજબ Sidebar ગોઠવે છે, અને ટેક્સ, કરન્સી તથા ઇમેઇલ ટેમ્પ્લેટ સેટ કરે છે.",
    },
    howItWorks: [
      { en: "Define custom Roles under Setup → Roles with exact module checkboxes.", gu: "Setup → Roles માં જઈ દરેક મોડ્યુલ માટે ચોક્કસ પરમિશન આપો." },
      { en: "Customize & lock Sidebar order, custom fields, currencies & GST settings.", gu: "Setup → Main Sidebar માંથી મેનુ ગોઠવો અને ટેક્સ/કરન્સી સેટ કરો." },
      { en: "Track every user action safely inside System Activity Logs & Reports.", gu: "Activity Logs અને Reports માં દરેક કામનો લાઇવ રિપોર્ટ જુઓ." },
    ],
    highlights: [
      { en: "Per-tenant Sidebar config & feature toggles", gu: "દરેક કંપની માટે અલગ Sidebar અને ફીચર ટોગલ" },
      { en: "Custom Fields & Email Template builder", gu: "કસ્ટમ ફિલ્ડ્સ અને ઇમેઇલ ટેમ્પ્લેટ્સ" },
      { en: "Full Activity Logs, Browser Analytics & Bulk Export", gu: "Activity Logs અને Bulk Data Export" },
    ],
    previewMock: {
      title: { en: "Governance & Audit", gu: "પરમિશન અને ઓડિટ" },
      rows: [
        { label: { en: "Custom Roles Defined", gu: "કસ્ટમ રોલ્સ" }, value: { en: "8 Role Profiles", gu: "8 રોલ પ્રોફાઇલ્સ" }, tone: "blue" },
        { label: { en: "Sidebar Lock Rules", gu: "સાઇડબાર કસ્ટમાઇઝેશન" }, value: { en: "Per-Tenant Active", gu: "દરેક કંપની મુજબ" }, tone: "purple" },
        { label: { en: "Audit Log Retention", gu: "ઓડિટ લોગ્સ" }, value: { en: "100% Tracked", gu: "સંપૂર્ણ ટ્રેક્ડ" }, tone: "green" },
      ],
    },
  },
  {
    id: "super-admin-servers",
    pillarId: "analytics-control",
    iconName: "Server",
    badge: { en: "SaaS Master", gu: "સુપર એડમિન" },
    name: { en: "Super Admin & Multi-Server Analytics", gu: "સુપર એડમિન અને મલ્ટી-સર્વર એનાલિટિક્સ" },
    tagline: {
      en: "Monitor every connected client server from one master dashboard",
      gu: "બધા કનેક્ટેડ ક્લાયન્ટ સર્વરનો ડેટા એક જ માસ્ટર ડેશબોર્ડમાં",
    },
    whatItDoes: {
      en: "Manages SaaS plans, renewals, custom domains & white-label client servers over HMAC-signed APIs — aggregating Leads, Tasks, Staff, Clients, Finance & Projects into one unified console.",
      gu: "SaaS પ્લાન, રિન્યુઅલ, કસ્ટમ ડોમેન અને અલગ સર્વર પર ચાલતા બધા ક્લાયન્ટનો Leads, Tasks, Staff અને Finance ડેટા એક જ ડેશબોર્ડમાં બતાવે છે.",
    },
    howItWorks: [
      { en: "Link any client's dedicated CRM server via URL, Tenant ID & encrypted secret.", gu: "Client ના અલગ સર્વરને URL, Company ID અને Secret થી કનેક્ટ કરો." },
      { en: "Push plan updates, expiry dates & feature add-ons directly from Master.", gu: "Master માંથી પ્લાન, તારીખ અને એડ-ઓન ફીચર્સ એક click માં sync કરો." },
      { en: "Open Server Analytics to inspect live KPIs, drill-down tables & CSV exports.", gu: "Server Analytics માં બધા સર્વરના લાઇવ KPI, ટેબલ અને CSV જુઓ." },
    ],
    highlights: [
      { en: "HMAC-SHA256 signed server-to-server control", gu: "HMAC-SHA256 સુરક્ષિત સર્વર-ટુ-સર્વર કનેક્શન" },
      { en: "3-min snapshot cache + offline fallback", gu: "3-મિનિટ કેશ + ઓફલાઇન સ્નેપશોટ બેકઅપ" },
      { en: "Currency-wise revenue & read-only CSV export", gu: "કરન્સી મુજબ રેવન્યુ અને Read-Only CSV એક્સપોર્ટ" },
    ],
    previewMock: {
      title: { en: "Master Control Console", gu: "માસ્ટર કંટ્રોલ કન્સોલ" },
      rows: [
        { label: { en: "Connected Client Servers", gu: "કનેક્ટેડ સર્વર્સ" }, value: { en: "Online Synced", gu: "ઓનલાઇન સિંક" }, tone: "green" },
        { label: { en: "Combined Active Staff", gu: "કુલ સક્રિય સ્ટાફ" }, value: { en: "Live Aggregated", gu: "લાઇવ ટોટલ" }, tone: "blue" },
        { label: { en: "Drill-Down Access", gu: "ડેટા ઇન્સ્પેક્શન" }, value: { en: "Read-Only + CSV", gu: "Read-Only + CSV" }, tone: "purple" },
      ],
    },
  },
  {
    id: "reports-utilities",
    pillarId: "analytics-control",
    iconName: "TrendingUp",
    badge: { en: "Insights & Utilities", gu: "રિપોર્ટ્સ અને યુટિલિટીઝ" },
    name: { en: "Reports, Media, Bookmarks & Bulk Export", gu: "Reports, Media, Bookmarks અને Bulk Export" },
    tagline: {
      en: "Sales/HRMS reports, marketing spend ROI & full workspace utilities",
      gu: "સેલ્સ/HRMS રિપોર્ટ્સ, માર્કેટિંગ ROI અને કંપની યુટિલિટીઝ",
    },
    whatItDoes: {
      en: "Brings together Sales & Staff Work Reports, Meta Marketing Spend tracking, Media library, Bookmarks, Announcements, Reminders, and Bulk Data Export across modules.",
      gu: "Sales અને Staff Work Reports, Meta Marketing Spend, Media ફાઇલો, Bookmarks, Announcements, Reminders અને Bulk Export ને એક સાથે આપે છે.",
    },
    howItWorks: [
      { en: "Open Reports or Staff Work Reports to filter performance by date & branch.", gu: "Reports અથવા Work Reports માં જઈ તારીખ અને બ્રાન્ચ મુજબ ફિલ્ટર કરો." },
      { en: "Publish company-wide Announcements, save Bookmarks & manage Media files.", gu: "Announcements પોસ્ટ કરો, Bookmarks સાચવો અને Media ફાઇલો ગોઠવો." },
      { en: "Use Bulk Export or Browser Analytics for clean compliance & backups.", gu: "બેકઅપ અને એનાલિસિસ માટે Bulk Export અને Browser Analytics વાપરો." },
    ],
    highlights: [
      { en: "Meta Ads Spend vs Lead Conversion ROI", gu: "Meta Ads ખર્ચ અને Lead ROI એનાલિસિસ" },
      { en: "Automated Daily Work Summary Cron", gu: "દૈનિક વર્ક સમરી ઓટોમેટિક રિપોર્ટ" },
      { en: "GDPR consent settings & Multi-Module Export", gu: "GDPR સેટિંગ્સ અને બલ્ક ડેટા એક્સપોર્ટ" },
    ],
    previewMock: {
      title: { en: "Reports & Workspace Utilities", gu: "રિપોર્ટ્સ અને યુટિલિટીઝ" },
      rows: [
        { label: { en: "Staff Work Reports", gu: "સ્ટાફ વર્ક રિપોર્ટ" }, value: { en: "Daily Auto-Summary", gu: "દૈનિક ઓટો સમરી" }, tone: "blue" },
        { label: { en: "Ad Spend & Leads ROI", gu: "એડ ખર્ચ અને લીડ ROI" }, value: { en: "3.8x ROAS", gu: "3.8x ROAS" }, tone: "green" },
        { label: { en: "Bulk Backup Export", gu: "બલ્ક બેકઅપ એક્સપોર્ટ" }, value: { en: "CSV / Excel Ready", gu: "CSV / Excel તૈયાર" }, tone: "amber" },
      ],
    },
  },
];
