export const HIGH_SIGNAL_TITLES: string[] = [
  "Founder", "Co-Founder", "CEO", "CTO", "CPO", "Chief",
  "General Partner", "Managing Director", "Angel Investor",
  "Venture Capital", "Principal", "Partner"
]

export const RECRUITER_TITLES: string[] = [
  "Recruiter", "Talent Acquisition", "HR ", "Headhunter",
  "Staffing", "Hiring Manager", "People Operations",
  "People Partner", "Technical Recruiter"
]

export const CUSTOMER_SIGNALS: string[] = [
  "Head of Engineering", "VP Engineering", "VP of Engineering",
  "Director of Engineering", "Head of Product", "VP Product",
  "Director of Product", "CTO", "Engineering Manager",
  "Head of Technology", "Director of Technology"
]

// Known VC/investor companies
export const VC_COMPANIES: string[] = [
  "Sequoia", "a16z", "Andreessen Horowitz", "Y Combinator", "YC",
  "Lightspeed", "Accel", "Index Ventures", "Bessemer", "Benchmark",
  "Founders Fund", "Khosla", "General Catalyst", "GV", "Google Ventures",
  "Greylock", "NEA", "Battery Ventures", "Tiger Global", "Coatue"
]

// FAANG and top-tier tech companies
export const TIER1_COMPANIES: string[] = [
  "Google", "Meta", "Apple", "Amazon", "Microsoft", "Netflix",
  "OpenAI", "Anthropic", "Stripe", "Databricks", "Airbnb", "Uber",
  "Lyft", "Twitter", "LinkedIn", "Salesforce", "Figma", "Notion"
]

export const COMPANY_SIGNALS = [...VC_COMPANIES, ...TIER1_COMPANIES]
