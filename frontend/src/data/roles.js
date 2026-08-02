const roles = [
  {
    id: 'backend-developer',
    title: 'Backend Developer',
    summary: 'Builds the "engine room" of an app — the part users never see, but that makes everything work.',
    dayToDay:
      'You write the code that runs on servers: handling requests from the app/website, talking to databases, making sure data is saved correctly and securely, and connecting different pieces of a system together. If a frontend developer builds the dashboard, you build the logic that fetches and processes the data shown on it.',
    goodFitIf:
      'You enjoy logic, problem-solving, and thinking about how systems fit together more than how things look visually.',
    coreSkills: ['Programming (Python, Java, Node.js, etc.)', 'Databases (SQL/NoSQL)', 'APIs (REST)', 'Git/version control'],
    growthSkills: ['System design', 'Docker/containers', 'Cloud basics (AWS/Azure/GCP)', 'Authentication & security basics'],
  },
  {
    id: 'frontend-developer',
    title: 'Frontend Developer',
    summary: 'Builds everything a user actually sees and clicks on in a website or app.',
    dayToDay:
      'You turn designs into working, interactive interfaces — buttons, forms, animations, layouts that work on both phones and laptops. You spend a lot of time making sure things look right and respond correctly to user actions.',
    goodFitIf:
      'You like visual, hands-on work and enjoy seeing immediate results from your code.',
    coreSkills: ['HTML/CSS', 'JavaScript', 'A framework (React, Vue, etc.)', 'Responsive design basics'],
    growthSkills: ['TypeScript', 'State management', 'Accessibility', 'Testing (Jest/React Testing Library)'],
  },
  {
    id: 'fullstack-developer',
    title: 'Full-Stack Developer',
    summary: 'Does a bit of everything — frontend and backend — often on smaller teams or startups.',
    dayToDay:
      'One day you might be building an API endpoint, the next day styling a form. You need to understand the whole picture of how an app works, from database to browser, even if you\'re not equally deep in every part.',
    goodFitIf:
      'You like variety and want broad exposure before specializing, or you\'re building solo/small-team projects.',
    coreSkills: ['Frontend basics (HTML/CSS/JS)', 'Backend basics (any language)', 'Databases', 'Git'],
    growthSkills: ['A specific framework stack (e.g. React + FastAPI)', 'Deployment/hosting', 'API design'],
  },
  {
    id: 'data-analyst',
    title: 'Data Analyst',
    summary: 'Looks at company data to answer real business questions — like "why did sales drop last month?"',
    dayToDay:
      'You pull data from spreadsheets or databases, clean it up, and build charts/dashboards that help a company make decisions. Less coding-heavy than most tech roles — more about asking the right questions and communicating findings clearly.',
    goodFitIf:
      'You like numbers, patterns, and explaining "why" behind data, but don\'t necessarily want to write complex software.',
    coreSkills: ['Excel/Spreadsheets', 'SQL', 'Data visualization (Tableau/Power BI)', 'Basic statistics'],
    growthSkills: ['Python (pandas)', 'A/B testing basics', 'Business/domain knowledge'],
  },
  {
    id: 'ml-engineer',
    title: 'Machine Learning Engineer',
    summary: 'Takes ML models (that predict or classify things) and makes them work reliably in a real product.',
    dayToDay:
      'You build and train models, but also spend a lot of time making sure they run efficiently, handle real-world messy data, and integrate into an actual application — this is more engineering-heavy than pure research.',
    goodFitIf:
      'You enjoy both the math/theory of ML and the practical software engineering needed to ship it.',
    coreSkills: ['Python', 'Machine learning fundamentals', 'PyTorch or TensorFlow', 'Data preprocessing'],
    growthSkills: ['Model deployment (APIs, Docker)', 'MLOps basics', 'Cloud ML services'],
  },
  {
    id: 'data-scientist',
    title: 'Data Scientist',
    summary: 'Uses data and statistics to answer complex, often research-style questions and build predictive models.',
    dayToDay:
      'More exploratory than a Data Analyst — you might design experiments, build models to predict customer behavior, or dig deep into "why" something is happening using statistics and machine learning.',
    goodFitIf:
      'You enjoy research-style thinking, statistics, and are comfortable with some ambiguity in problems.',
    coreSkills: ['Python or R', 'Statistics', 'SQL', 'Data visualization'],
    growthSkills: ['Machine learning', 'Experiment design (A/B testing)', 'Communicating findings to non-technical people'],
  },
  {
    id: 'devops-engineer',
    title: 'DevOps Engineer',
    summary: 'Makes sure code gets from a developer\'s laptop to real users smoothly, and that systems stay running.',
    dayToDay:
      'You build and maintain the pipelines that test and deploy code automatically, manage cloud infrastructure, and set up monitoring so the team knows immediately if something breaks in production.',
    goodFitIf:
      'You like systems-level thinking, automation, and behind-the-scenes reliability work over building user-facing features.',
    coreSkills: ['Linux basics', 'Git', 'CI/CD concepts', 'Cloud basics (AWS/Azure/GCP)'],
    growthSkills: ['Docker & Kubernetes', 'Infrastructure as code (Terraform)', 'Monitoring tools'],
  },
  {
    id: 'mobile-developer',
    title: 'Mobile App Developer',
    summary: 'Builds apps that run on phones — either Android, iOS, or both at once.',
    dayToDay:
      'Similar mindset to frontend development, but for phone-specific constraints: touch interactions, offline behavior, app store requirements, and performance on smaller devices.',
    goodFitIf:
      'You want to build things people install and use daily, and enjoy platform-specific detail work.',
    coreSkills: ['Java/Kotlin (Android) or Swift (iOS), or React Native/Flutter for cross-platform', 'UI design basics', 'APIs'],
    growthSkills: ['App store deployment', 'Push notifications', 'Offline data storage'],
  },
  {
    id: 'qa-sdet',
    title: 'QA Engineer / SDET',
    summary: 'Makes sure software actually works correctly before it reaches real users — by breaking it on purpose.',
    dayToDay:
      'You write automated tests that check an app\'s behavior, hunt for bugs, and work closely with developers to catch issues early. SDET (Software Development Engineer in Test) roles lean more toward writing test automation code, closer to a developer role.',
    goodFitIf:
      'You\'re detail-oriented, enjoy thinking about edge cases and "what could go wrong," and like a mix of coding and critical thinking.',
    coreSkills: ['Programming basics', 'Testing frameworks (Selenium, Pytest, Jest)', 'Understanding of APIs'],
    growthSkills: ['CI/CD integration', 'Performance testing', 'Test strategy design'],
  },
  {
    id: 'product-manager',
    title: 'Product Manager (Technical)',
    summary: 'Decides what a product should do next — the bridge between users, business goals, and engineers.',
    dayToDay:
      'You talk to users, prioritize features, write specs for what needs to be built, and work daily with designers and engineers to ship things. Less coding, more decision-making and communication — though technical PMs often have engineering backgrounds.',
    goodFitIf:
      'You like understanding user problems, making tradeoff decisions, and communicating across technical and non-technical people.',
    coreSkills: ['Communication', 'Basic technical literacy', 'Prioritization frameworks', 'User research basics'],
    growthSkills: ['SQL for data-informed decisions', 'Wireframing tools', 'Agile/Scrum'],
  },
  {
    id: 'cybersecurity-analyst',
    title: 'Cybersecurity Analyst',
    summary: 'Protects systems and data from attacks — thinks like an attacker to defend like a defender.',
    dayToDay:
      'You monitor systems for suspicious activity, investigate security incidents, and help fix vulnerabilities before they\'re exploited. Entry-level roles often focus on monitoring and following established procedures.',
    goodFitIf:
      'You\'re curious about how systems can be broken into, enjoy investigation-style problem solving, and like the idea of "defense" work.',
    coreSkills: ['Networking basics', 'Operating systems (Linux especially)', 'Security fundamentals'],
    growthSkills: ['Penetration testing basics', 'Security certifications (Security+)', 'Scripting (Python/Bash)'],
  },
  {
    id: 'bioinformatics-researcher',
    title: 'Bioinformatics / Computational Biology Researcher',
    summary: 'Uses programming and data science to solve biology problems — like understanding proteins or diseases.',
    dayToDay:
      'You build or use computational models to analyze biological data (like DNA sequences or protein structures), often as part of academic research or biotech companies. Involves both coding and understanding the underlying biology.',
    goodFitIf:
      'You enjoy both biology/chemistry and programming, and like research-style, open-ended problems.',
    coreSkills: ['Python', 'Statistics', 'Basic biology/biochemistry knowledge', 'Data analysis'],
    growthSkills: ['Machine learning', 'Domain-specific tools (BLAST, PyMOL, etc.)', 'Research paper writing'],
  },
]

export default roles