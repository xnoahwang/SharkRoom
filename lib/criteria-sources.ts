// Citations for each persona's hardcoded criteria — sourced from their public work, books,
// shareholder letters, TED talks, podcasts, and on-camera patterns. Used to power the (i)
// info tooltip in the UI so judges can see where the criteria came from instead of assuming
// we made them up.

export interface CriteriaSource {
    framework: string         // short label, e.g. "Berkshire Hathaway letters"
    references: string[]      // bullet points of specific sources / quotes / works
    note?: string             // optional one-liner about the methodology
}

export const CRITERIA_SOURCES: Record<string, CriteriaSource> = {
    "mark-cuban": {
        framework: "Shark Tank deal patterns + Cuban's public investing principles",
        references: [
            "Shark Tank seasons 1–16 — recurring questions about market size, sales, and ask vs. equity",
            "blogmaverick.com — Cuban's posts on hustle, domain expertise, and unit economics",
            "How Mark Cuban evaluates pitches (Forbes, CNBC interviews) — moat, founder grit, ask reasonableness",
        ],
        note: "Criteria reflect the questions Cuban repeatedly asks on Shark Tank and writes about on his blog.",
    },

    "barbara-corcoran": {
        framework: "Corcoran's 'buy the entrepreneur' framework",
        references: [
            "Barbara Corcoran on Shark Tank — her stated 60% gut, 40% question approach",
            "'Shark Tales' (book) — chapters on reading founders in 90 seconds",
            "Corcoran podcast 'Business Unusual' — recurring focus on founder energy and authenticity",
        ],
        note: "Criteria emphasize founder over business, matching Corcoran's stated investing thesis.",
    },

    "kevin-oleary": {
        framework: "Mr. Wonderful's financial discipline framework",
        references: [
            "Shark Tank — 'royalty deals', unit economics drilling, ask-sizing critiques",
            "'Cold Hard Truth' (book) — money rules, returns, and discipline",
            "O'Leary Ventures investing thesis — capital efficiency and exit math",
        ],
        note: "Criteria mirror O'Leary's repeated drilling on margins, CAC, and investor return.",
    },

    "warren-buffett": {
        framework: "Berkshire Hathaway investment principles",
        references: [
            "Berkshire Hathaway Annual Shareholder Letters (1977–present) — moat, simplicity, long-term ownership",
            "Buffett's 2008 Notre Dame talk — 'never invest in a business you cannot understand'",
            "'The Essays of Warren Buffett' (Cunningham, ed.) — management quality and predictability",
        ],
        note: "Criteria are direct mappings of Buffett's published investment filters.",
    },

    "jensen-huang": {
        framework: "Jensen Huang's platform and craft thinking",
        references: [
            "NVIDIA GTC keynotes (2014–present) — platform vs. product, decade-long bets",
            "Jensen Huang at Stanford GSB — 'suffering' and craft depth",
            "Acquired podcast: NVIDIA series — recurring lens of architecture and scaling",
        ],
        note: "Criteria reflect Jensen's repeated focus on platform potential and technical craft.",
    },

    "elon-musk": {
        framework: "First-principles thinking + 10x ambition",
        references: [
            "Elon Musk on first-principles reasoning (TED 2013, multiple podcast appearances)",
            "'Elon Musk' biography (Walter Isaacson, 2023) — 'physics of the problem' approach",
            "SpaceX/Tesla engineering reviews — emphasis on incrementalism rejection and 10x targets",
        ],
        note: "Criteria capture Musk's stated approach: strip to physics, demand 10x, expose execution risk.",
    },

    "linus-torvalds": {
        framework: "Linux Kernel Mailing List engineering critiques",
        references: [
            "Linux Kernel Mailing List archives — Linus's well-documented technical critiques",
            "TED 2016: 'The mind behind Linux' — simplicity, taste, and quality",
            "Git design notes — buzzword skepticism and engineering minimalism",
        ],
        note: "Criteria distill the recurring themes of Linus's public technical reviews.",
    },

    "vinh-giang": {
        framework: "Vinh Giang's vocal image and stage communication framework",
        references: [
            "Vinh Giang on 'vocal image' — pace, pitch, tone, volume, melody (vinhgiang.com)",
            "Vinh's keynote talks on TEDx, Asian Speakers Conference — body language and pause work",
            "Vinh Giang Instagram/YouTube tutorials — practical delivery techniques",
        ],
        note: "Criteria are the five pillars Vinh teaches in his communication coaching curriculum.",
    },

    "simon-sinek": {
        framework: "Start With Why + Golden Circle",
        references: [
            "'Start With Why' (book, 2009) — purpose-driven communication",
            "TED Talk 'How great leaders inspire action' (2009)",
            "'The Infinite Game' (book, 2019) — long-term audience-first thinking",
        ],
        note: "Criteria match Sinek's published Why → How → What model and emotional resonance work.",
    },
}

// ─── Generic role-level sources (for end users, dynamic personas) ───────────

export const ROLE_CRITERIA_SOURCES: Record<string, CriteriaSource> = {
    end_user: {
        framework: "Voice-of-customer + Jobs to be Done research",
        references: [
            "'Jobs to be Done' (Christensen, Hall, Dillon, Duncan) — problem relevance and willingness to pay",
            "B2C usability research patterns — solution clarity, trust, ease of adoption",
            "Live community signals from Reddit/forums (when 'Community Research' shows results)",
        ],
        note: "End-user criteria are grounded in JTBD and supplemented with live web research per segment.",
    },
}
