import type { AlternativesOutput, AnalysisOutput, BallotOutput, Brief, DebateOutput, FaultLinesOutput, VerdictOutput } from "@/orchestration/schemas";
import type { DeliverableType } from "@/execution/catalog";
import type { BudgetContent, DocumentContent, PlanOutput, ProjectionContent } from "@/execution/schemas";
import type { Intake } from "@/lib/types";

/**
 * The sample meeting. Written by hand to show how the council works before an
 * API key exists. It answers one fixed case and is labelled as a sample
 * wherever it appears. No other problem can ever reach this content.
 */
export const DEMO_INTAKE: Intake = {
  problem:
    "I have ₹50,000 available. I want to start an online business in India. I have 10 hours per week. Help me identify a realistic opportunity and build a profitable execution plan.",
  objective: "Find one realistic online business I can start and make profitable.",
  category: "entrepreneurship",
  budget: "₹50,000",
  timeline: "First income within 3 months",
  location: "India",
  resources: "An Android phone, 10 hours a week, no team",
};

const brief: Brief = {
  statement:
    "Good evening. Someone has fifty thousand rupees, ten hours a week and a phone, and wants an online business in India that actually makes a profit. The money is modest, but the scarce thing is time: about forty-three hours a month. So I want each of you to back one idea, show me the arithmetic, and tell me how we find out cheaply if you are wrong.",
  title: "First online business with ₹50,000",
  restated_problem:
    "Choose one online business that one person can start with ₹50,000 and about 43 hours a month, and plan how to reach profit without risking the whole amount on an untested idea.",
  success_definition: "Paying customers within three months, with most of the ₹50,000 still in the bank if the idea fails.",
  category: "entrepreneurship",
  complexity: "moderate",
  stakes: "medium",
  stakes_reason: "₹50,000 is real savings for most people, but the plan can be tested in small steps and stopped.",
  sensitive_domains: ["financial"],
  required_expertise: [
    { domain: "market", importance: 5, why: "Nothing works unless somebody already wants to pay for it." },
    { domain: "finance", importance: 5, why: "₹50,000 disappears quickly in stock or ads, so the arithmetic has to hold." },
    { domain: "execution", importance: 4, why: "Ten hours a week rules out most business models." },
    { domain: "strategy", importance: 3, why: "The choice should still make sense after the first year." },
    { domain: "critique", importance: 2, why: "Beginner business ideas tend to go unchallenged." },
  ],
  missing_information: [
    { item: "The person's existing skills and contacts", essential: false, question: "What have people already paid you for, or asked you to help with?" },
    { item: "Whether the ₹50,000 can be lost", essential: false, question: "Could you afford to lose this money?" },
  ],
  research_queries: [],
};

const analyses: Record<string, AnalysisOutput> = {
  market_researcher: {
    statement:
      "Look at any market street. The kirana store, the tailor, the coaching centre: they sell to people who search on a phone, and many of them have a wrong map pin, no photos and no catalogue on WhatsApp. I would sell them one finished thing: get your shop found and ready to take orders on WhatsApp, for twenty-five hundred rupees. The buyer is easy to meet, and you find out in days whether they will pay.",
    recommendation: "APPROVE_WITH_CONDITIONS",
    proposal: {
      title: "Paid online setup for local shops",
      summary: "Set up a shop's Google Business Profile, WhatsApp catalogue and 20 product photos for ₹2,500, then offer ₹800 a month to keep it current.",
    },
    reasoning: [
      "The buyer can be met in person this week, so no advertising is needed to start.",
      "The work can be done from an Android phone, which the person already has.",
      "A paid pilot answers the only question that matters: will a shop owner hand over money?",
    ],
    evidence: [
      { claim: "Many small shops have incomplete online listings.", type: "unverified_assumption", source_ids: [] },
      { claim: "A walk down one street to check 30 shops on a map app would confirm or reject this in an afternoon.", type: "interpretation", source_ids: [] },
    ],
    assumptions: ["Owners see being found online as worth paying for.", "The person is willing to approach strangers."],
    risks: [
      { risk: "Owners say yes to free help and no to paying.", likelihood: "high", impact: "high", mitigation: "Ask for payment before doing any work." },
      { risk: "Owners expect endless small changes.", likelihood: "medium", impact: "medium", mitigation: "Write down what is included and price the rest." },
    ],
    conflicting_evidence: [],
    limitations: ["No live research was done for this sample, so demand is untested."],
    confidence: 0.62,
    objections: ["The question assumes online means selling products. Services need far less cash."],
    next_actions: ["Check 30 shops on a map app and record what is missing.", "Pitch ten of them with a printed before-and-after page."],
    information_gaps: [],
  },
  financial_analyst: {
    statement:
      "I priced the popular answer first, a small product store. Sell at five ninety-nine, take away the product, shipping, fees and two hundred rupees of ads, and about fifty-nine rupees are left before a single return. A service has no stock. At twenty-five hundred a setup and eight hundred a month, twelve care clients and two new ones bring in fourteen thousand six hundred. That is the only version I can fund and still keep thirty thousand in reserve.",
    recommendation: "APPROVE_WITH_CONDITIONS",
    proposal: {
      title: "Service first, with ₹30,000 locked away",
      summary: "Fund only a low-cost service, release money in stages, and keep ₹30,000 untouched until paying clients cover the running costs.",
    },
    reasoning: [
      "Product store, per order: ₹599 − ₹220 product − ₹90 shipping and packing − ₹30 fees − ₹200 ads = ₹59.",
      "Service, steady month: 2 setups × ₹2,500 + 12 care clients × ₹800 = ₹14,600.",
      "Running costs of about ₹1,200 a month leave roughly ₹13,400 before tax.",
      "At ₹59 an order, matching that takes about 227 orders a month.",
    ],
    evidence: [
      { claim: "Product, shipping, fee and advertising costs used here.", type: "estimate", source_ids: [] },
      { claim: "Running costs near ₹1,200 a month for data, travel and tools.", type: "estimate", source_ids: [] },
    ],
    assumptions: ["Twelve clients keep paying for monthly care.", "No tax registration cost at this size. This must be checked."],
    risks: [
      { risk: "Clients pay for setup and then cancel the monthly care.", likelihood: "high", impact: "medium", mitigation: "Plan on half of them staying, and price setup so it pays on its own." },
    ],
    conflicting_evidence: [],
    limitations: ["Every price is an estimate to be checked with real quotes."],
    confidence: 0.66,
    objections: ["Profitable in three months is possible only if almost nothing is spent before the first sale."],
    next_actions: ["Move ₹30,000 to a separate account today.", "Set a hard limit of ₹6,000 for the test."],
    information_gaps: [],
  },
  strategist: {
    statement:
      "I disagree with my colleagues about where this leads. Setting up shops one by one sells your hours, and you only have ten a week. In two years you own a tiring job. I would rather build something once and sell it many times: ready-made templates for small Indian businesses, such as quotation sheets, stock trackers and price lists. The start is slower, but every sale after the first costs almost nothing.",
    recommendation: "APPROVE",
    proposal: {
      title: "Digital templates for small businesses",
      summary: "Build five practical spreadsheet and document templates, sell them at ₹299 each and grow a small catalogue over a year.",
    },
    reasoning: [
      "Time is the tightest limit, so the model should not need more hours for each sale.",
      "Templates cost little to make and nothing to store.",
      "A narrow niche is easier to be known for than general help.",
    ],
    evidence: [{ claim: "Small businesses will buy a template instead of using a free one.", type: "unverified_assumption", source_ids: [] }],
    assumptions: ["The person can make templates better than the free ones.", "Buyers can be reached without a large advertising budget."],
    risks: [{ risk: "Nobody finds the templates.", likelihood: "high", impact: "high", mitigation: "Collect 50 interested people before building more than one." }],
    conflicting_evidence: [],
    limitations: ["This has not been costed in detail."],
    confidence: 0.55,
    objections: ["A quick first sale can lock the person into the wrong business."],
    next_actions: ["Ask 15 small business owners which sheet wastes most of their time."],
    information_gaps: [],
  },
  execution_specialist: {
    statement:
      "Ten hours a week is forty-three hours a month, and that decides more than anything else tonight. A shop setup is about five hours of work plus two hours of selling. Monthly care is ninety minutes. So two new clients and twelve care clients come to thirty-two hours, plus six for admin. It fits, just. A product store does not: packing, returns and messages alone would eat the week.",
    recommendation: "APPROVE",
    proposal: {
      title: "A 21-day test that fits the calendar",
      summary: "Three weeks, thirty hours, thirty shops approached, and a yes or no at the end based on money received.",
    },
    reasoning: [
      "New client: 5 hours delivery + 2 hours selling = 7 hours.",
      "Steady month: 2 × 7 + 12 × 1.5 + 6 admin = 38 of 43 hours.",
      "Thirty pitches at 20 minutes each is 10 hours, so the test fits in three weeks.",
    ],
    evidence: [
      { claim: "Five hours to set up one shop, including photos.", type: "estimate", source_ids: [] },
      { claim: "Ten hours a week is about 43 hours a month.", type: "interpretation", source_ids: [] },
    ],
    assumptions: ["The first setup takes twice as long as the fifth."],
    risks: [{ risk: "Selling gets skipped because delivery feels more comfortable.", likelihood: "medium", impact: "high", mitigation: "Block two fixed selling hours every week." }],
    conflicting_evidence: [],
    limitations: ["Durations are guesses until the first shop is done."],
    confidence: 0.7,
    objections: ["The plan has five spare hours a month, so one difficult client breaks it."],
    next_actions: ["Set up one shop free for a friend and time every step."],
    information_gaps: [],
  },
  devils_advocate: {
    statement:
      "Everyone is assuming that because shops have poor listings, owners want them fixed. I see the opposite. Those listings are free to fix. The owner has had years to do it and has not. That might mean they cannot, or it might mean they do not care. Nobody at this table knows which, and the entire plan rests on it.",
    recommendation: "NEED_MORE_INFORMATION",
    proposal: {
      title: "Prove payment before planning anything",
      summary: "Spend nothing except time until strangers have paid. If they will not, drop the idea rather than adjusting it.",
    },
    reasoning: [
      "A visible problem is not the same as a problem people pay to solve.",
      "The setup uses free tools, so the price is entirely for convenience.",
      "Friends saying it is a good idea is not evidence.",
    ],
    evidence: [{ claim: "Owners have left listings incomplete by choice or by neglect.", type: "unverified_assumption", source_ids: [] }],
    assumptions: ["What owners do says more than what they say."],
    risks: [{ risk: "Months go into a service nobody renews.", likelihood: "medium", impact: "high", mitigation: "Decide the stopping point now, while nobody is attached to it." }],
    conflicting_evidence: [],
    limitations: ["I am assigned to disagree, so weigh this accordingly."],
    confidence: 0.6,
    objections: ["The question assumes a business should be started at all. Keeping the ₹50,000 is a real option."],
    next_actions: ["Ask five owners to pay today, and count."],
    information_gaps: [],
  },
};

const faultLines: FaultLinesOutput = {
  statement:
    "I hear one leading idea, a paid setup service for local shops, and two serious doubts about it. First, does the shop owner care enough to pay? Second, is this a business, or simply a second job? Atlas would build templates instead. Ledger and Tempo have shown me that a product store does not fit the money or the hours, and nobody disagreed. Gadfly, you have the floor.",
  leading_proposal: {
    title: "Paid online setup for local shops",
    summary: "₹2,500 to get a shop found on maps and ready for WhatsApp orders, then ₹800 a month to keep it current.",
    backed_by: ["market_researcher", "financial_analyst"],
  },
  fault_lines: [
    {
      question: "Will shop owners pay for something they could do free?",
      sides: [
        { position: "Yes, they pay for it to be done and working.", agent_ids: ["market_researcher"] },
        { position: "Their inaction suggests they do not value it.", agent_ids: ["devils_advocate"] },
      ],
    },
    {
      question: "Sell hours now, or build something that sells without hours?",
      sides: [
        { position: "Service first, because it earns within weeks.", agent_ids: ["financial_analyst", "execution_specialist"] },
        { position: "Templates, because a service cannot grow past ten hours a week.", agent_ids: ["strategist"] },
      ],
    },
  ],
  agreements: ["A product store with stock and ads does not suit this budget or these hours."],
};

const debate: Record<string, DebateOutput> = {
  "debate:2:devils_advocate": {
    statement:
      "Compass, you said the owner is easy to meet. Easy to meet is not eager to pay. They have ignored a free fix for years, and you have not explained why your invoice changes that. And Ledger, your fourteen thousand six hundred leans on twelve shops paying every single month. Take away half of those and show me the number again.",
    responses: [],
    objections: [
      {
        target_agent_id: "market_researcher",
        challenged_claim: "A paid pilot answers the only question that matters",
        objection: "The pilot as described lets owners say they are interested. Interest has no cost. Unless money is taken before the work, the test will pass whether or not the business is real.",
        severity: "critical",
      },
      {
        target_agent_id: "financial_analyst",
        challenged_claim: "12 care clients × ₹800",
        objection: "Nobody has shown that a shop renews monthly care once the listing works. If half cancel, most of the income goes with them.",
        severity: "material",
      },
    ],
    evidence: [],
    position: { recommendation: "NEED_MORE_INFORMATION", changed: false, reason: "The central assumption is still untested." },
    confidence: 0.62,
  },
  "debate:2:strategist": {
    statement:
      "Gadfly is testing whether it sells. I am asking what happens if it does. Compass, suppose you win. Ten hours a week gives you two new shops a month, for ever. You cannot raise that without hiring, and you cannot hire on eight hundred rupees. Tell me how this ever becomes more than pocket money.",
    responses: [],
    objections: [
      {
        target_agent_id: "market_researcher",
        challenged_claim: "Set up a shop, then offer ₹800 a month to keep it current",
        objection: "Income is tied to the person's own hours, so the business stops growing at about 14 clients.",
        severity: "material",
      },
    ],
    evidence: [],
    position: { recommendation: "APPROVE", changed: false, reason: "Templates still scale better." },
    confidence: 0.52,
  },
  "debate:2:execution_specialist": {
    statement:
      "Atlas, your idea has its own arithmetic. To match thirteen thousand a month you need forty-six template sales. If two visitors in a hundred buy, that is twenty-three hundred visitors every month, and today there are none. Building that audience is the real work, and it does not fit in ten hours a week alongside making the product.",
    responses: [],
    objections: [
      {
        target_agent_id: "strategist",
        challenged_claim: "Every sale after the first costs almost nothing",
        objection: "Finding buyers is the cost. ₹13,000 a month at about ₹284 net per sale is 46 sales. At a 2% purchase rate that needs about 2,300 visitors a month, starting from zero.",
        severity: "material",
      },
    ],
    evidence: [
      { claim: "₹299 less about 5% payment fees leaves ₹284.", type: "estimate", source_ids: [] },
      { claim: "A 2% purchase rate for a cold audience.", type: "unverified_assumption", source_ids: [] },
    ],
    position: { recommendation: "APPROVE", changed: false, reason: "The service is still the only option that fits the hours." },
    confidence: 0.72,
  },
  "debate:2:market_researcher": {
    statement:
      "Gadfly, you are right, and I am changing the test. No interest forms. The owner pays fifteen hundred in advance or it does not count. Three payments from thirty shops, or we stop. Atlas, I accept that it caps out. But fourteen shops will tell you which template they would actually buy, and that is the audience you are missing.",
    responses: [
      {
        objection_id: "O1",
        stance: "concede",
        response: "Agreed. Only an advance payment of ₹1,500 counts. The pass line is 3 paid out of 30 approached, within 21 days.",
      },
      {
        objection_id: "O3",
        stance: "partially_concede",
        response: "It does cap out near 14 clients. That is acceptable for the first six months, because those clients show which ready-made product is worth building next.",
      },
    ],
    objections: [],
    evidence: [{ claim: "Three out of thirty is a sensible pass line for a first pitch.", type: "estimate", source_ids: [] }],
    position: { recommendation: "APPROVE_WITH_CONDITIONS", changed: false, reason: "Same proposal, with a much stricter test." },
    confidence: 0.68,
  },
  "debate:2:financial_analyst": {
    statement:
      "Here is the harder number. Six care clients instead of twelve gives nine thousand eight hundred a month, and eighty-six hundred after costs. Smaller, still positive, because setup pays for itself. But Compass, you have not said what the test may spend. If printing, travel and tools creep up to twenty thousand, we have lost the argument for doing this at all.",
    responses: [
      {
        objection_id: "O2",
        stance: "partially_concede",
        response: "With half the care clients: 2 × ₹2,500 + 6 × ₹800 = ₹9,800, less ₹1,200 costs = ₹8,600. The plan survives, but the target should be this figure and not the higher one.",
      },
    ],
    objections: [
      {
        target_agent_id: "market_researcher",
        challenged_claim: "Three payments from thirty shops, or we stop",
        objection: "The test has a pass line but no spending limit, so it could use up a large part of the ₹50,000 before anyone decides.",
        severity: "material",
      },
    ],
    evidence: [{ claim: "Half of the care clients cancel.", type: "estimate", source_ids: [] }],
    position: { recommendation: "APPROVE_WITH_CONDITIONS", changed: false, reason: "It works on the lower figure if the test is capped." },
    confidence: 0.7,
  },
  "right_of_reply:2:strategist": {
    statement:
      "Tempo, I cannot answer the twenty-three hundred visitors. I have no way to find them on this budget, and I would be asking someone to build for an audience that does not exist. So I am changing my mind. Do the service first. But write down every question a shop asks twice, because that list is the product.",
    responses: [
      {
        objection_id: "O4",
        stance: "concede",
        response: "Conceded. Without an audience, templates are the second step and not the first. The service should be used to find out which template shops would pay for.",
      },
    ],
    objections: [],
    evidence: [],
    position: { recommendation: "APPROVE_WITH_CONDITIONS", changed: true, reason: "The visitor arithmetic rules out templates as a starting point." },
    confidence: 0.64,
  },
  "right_of_reply:2:market_researcher": {
    statement:
      "That is fair, Ledger. Six thousand rupees, not one more, until three shops have paid. Printing, travel, a phone tripod and a contingency all come out of that. If the money runs out before the three payments arrive, that is an answer too.",
    responses: [
      { objection_id: "O5", stance: "concede", response: "The test is capped at ₹6,000 in total. Reaching the cap without three advance payments counts as a fail." },
    ],
    objections: [],
    evidence: [],
    position: { recommendation: "APPROVE_WITH_CONDITIONS", changed: false, reason: "The cap makes the test cheap to fail." },
    confidence: 0.7,
  },
};

const alternatives: AlternativesOutput = {
  statement:
    "The debate has moved. The service now has a real test, a pass line and a spending cap, and Atlas has come across to it. I will put four options to you: the capped service, templates, a product store, or keeping the money and only interviewing for a month. The motion is the first one. Vote on what you now believe, not on what you said an hour ago.",
  options: [
    {
      id: "A",
      title: "Paid shop setup, after a capped 21-day test",
      summary: "Pitch 30 local shops. Continue only if 3 pay ₹1,500 in advance within 21 days. Then ₹2,500 per setup and optional care at ₹800 a month.",
      key_tradeoff: "Earns quickly, but income is limited by the person's own hours.",
      estimated_cost: "₹6,000 for the test, up to ₹20,000 in total",
    },
    {
      id: "B",
      title: "Digital templates",
      summary: "Build and sell ready-made business templates at ₹299 each.",
      key_tradeoff: "Can grow without more hours, but starts with no audience.",
      estimated_cost: "₹5,000 to ₹15,000",
    },
    {
      id: "C",
      title: "Small product store",
      summary: "Buy a small stock and sell through social media and ads.",
      key_tradeoff: "Familiar model, with thin margins and work every day.",
      estimated_cost: "Most of the ₹50,000",
    },
    {
      id: "D",
      title: "Keep the money and interview for four weeks",
      summary: "Talk to 20 business owners before choosing anything.",
      key_tradeoff: "Costs nothing, but conversations do not prove that people will pay.",
      estimated_cost: "₹0 to ₹1,000",
    },
  ],
  motion: {
    option_id: "A",
    text: "Start a paid online setup service for local shops, spending no more than ₹6,000 until three shops have each paid ₹1,500 in advance, within 21 days. Otherwise stop.",
  },
};

const CRITERIA = ["cost", "feasibility", "impact", "risk", "simplicity", "speed", "scalability"];
/** Ratings per member: options A to D, each across the seven default criteria. */
const RATINGS: Record<string, number[][]> = {
  market_researcher: [[9, 8, 7, 7, 7, 9, 4], [8, 5, 5, 6, 6, 3, 9], [3, 4, 5, 3, 3, 5, 6], [10, 9, 3, 9, 9, 4, 3]],
  financial_analyst: [[9, 8, 6, 8, 7, 8, 4], [8, 5, 5, 6, 6, 3, 8], [2, 3, 4, 2, 3, 4, 6], [10, 9, 2, 9, 9, 3, 2]],
  strategist: [[8, 7, 6, 7, 6, 8, 4], [8, 5, 7, 5, 6, 4, 9], [3, 4, 5, 3, 3, 5, 7], [10, 9, 4, 9, 9, 4, 4]],
  execution_specialist: [[9, 9, 7, 7, 7, 9, 4], [7, 4, 5, 5, 5, 3, 8], [3, 2, 4, 3, 2, 4, 6], [10, 9, 3, 9, 9, 4, 3]],
  devils_advocate: [[8, 6, 5, 6, 6, 7, 3], [7, 4, 4, 5, 5, 3, 7], [2, 3, 3, 2, 3, 4, 5], [10, 9, 5, 9, 9, 6, 3]],
};
const ratings = (agentId: string): BallotOutput["ratings"] =>
  RATINGS[agentId].flatMap((row, option) => row.map((score, i) => ({ option_id: "ABCD"[option], criterion_id: CRITERIA[i], score })));

const ballots: Record<string, BallotOutput> = {
  market_researcher: {
    statement: "Yes, if the money comes first. Three advance payments, or we stop. That condition is Gadfly's, and it made my own proposal better.",
    ratings: ratings("market_researcher"),
    preferred_option_id: "A",
    vote: "APPROVE_WITH_CONDITIONS",
    reason: "Gadfly's objection turned a survey into a real test. With advance payment required, a pass means something.",
    conditions: ["Three shops pay ₹1,500 in advance within 21 days.", "The offer is written down so extra work is priced."],
    confidence: 0.7,
    missing_expertise: ["Someone who has sold to local shops"],
    conflict_of_interest: "This was my own proposal.",
  },
  financial_analyst: {
    statement: "Yes, on two conditions. The test stops at six thousand rupees, and thirty thousand is not touched at all. On the lower figure it still pays.",
    ratings: ratings("financial_analyst"),
    preferred_option_id: "A",
    vote: "APPROVE_WITH_CONDITIONS",
    reason: "Even with half the care clients the plan leaves about ₹8,600 a month, and a failed test costs at most 12% of the money.",
    conditions: ["Spend at most ₹6,000 before three advance payments.", "Keep ₹30,000 in reserve."],
    confidence: 0.72,
    missing_expertise: ["A tax professional for registration questions"],
    conflict_of_interest: null,
  },
  strategist: {
    statement: "Yes, and I did not expect to say that. The visitor numbers beat my templates. But keep the list of repeated questions, or you will still be setting up shops in three years.",
    ratings: ratings("strategist"),
    preferred_option_id: "A",
    vote: "APPROVE_WITH_CONDITIONS",
    reason: "Tempo's arithmetic showed that templates need an audience first. The service can find it.",
    conditions: ["Record what shops repeatedly ask for and review it at day 90."],
    confidence: 0.64,
    missing_expertise: [],
    conflict_of_interest: null,
  },
  execution_specialist: {
    statement: "Yes. It fits the hours, the first step takes one evening, and we will know in three weeks.",
    ratings: ratings("execution_specialist"),
    preferred_option_id: "A",
    vote: "APPROVE",
    reason: "It is the only option whose hours add up: 38 of 43 in a steady month.",
    conditions: [],
    confidence: 0.74,
    missing_expertise: [],
    conflict_of_interest: null,
  },
  devils_advocate: {
    statement: "I will not vote yes to a guess, even a cheap one. The test is good. Run it, and then ask me again. Until three strangers have paid, this council does not know whether there is a business here.",
    ratings: ratings("devils_advocate"),
    preferred_option_id: "D",
    vote: "NEED_MORE_INFORMATION",
    reason: "My first objection was accepted, not answered. The test is the right way to answer it, but the vote is being held before the evidence exists.",
    conditions: ["Decide after the 21-day test, not before."],
    confidence: 0.6,
    missing_expertise: ["Anyone who has asked a shop owner directly"],
    conflict_of_interest: null,
  },
};

const verdict: VerdictOutput = {
  statement:
    "The council says go, with conditions. Start a paid setup service for local shops, but treat the first three weeks as a test and not as a launch. Spend at most six thousand rupees. If three shops pay fifteen hundred in advance, continue. If they do not, stop, and you still have forty-four thousand. Gadfly is right that we are deciding before the evidence is in. That is exactly why the test comes first.",
  outcome: "PROCEED_WITH_CONDITIONS",
  headline: "Start a paid online setup service for local shops, but spend no more than ₹6,000 until three shops have paid you in advance, within 21 days.",
  recommended_option_id: "A",
  executive_summary:
    "With ₹50,000 and about 43 hours a month, time is the real limit. A product store leaves roughly ₹59 an order and needs daily work. Templates could grow, but need about 2,300 visitors a month that do not exist yet. Setting up local shops online needs almost no stock or ads and can be tested in three weeks for ₹6,000. On the cautious figure it earns about ₹8,600 a month. Nobody has yet shown that shop owners will pay, so the first step is to find out.",
  reasoning: [
    { point: "It is the only option that fits both the money and the hours.", agent_ids: ["financial_analyst", "execution_specialist"] },
    { point: "Advance payment turns the pilot into real evidence of demand.", agent_ids: ["devils_advocate", "market_researcher"] },
    { point: "It still pays if half of the monthly clients leave: about ₹8,600 after costs.", agent_ids: ["financial_analyst"] },
    { point: "Repeated questions from shops show which template to build later, which gives the business room to grow.", agent_ids: ["strategist"] },
  ],
  supporting_evidence: [
    { claim: "Steady month on the cautious case: 2 setups and 6 care clients bring in ₹9,800.", type: "estimate", source_ids: [] },
    { claim: "Many local shops have incomplete listings.", type: "unverified_assumption", source_ids: [] },
  ],
  conflicting_evidence: ["Owners have left free listings unfixed for years, which may mean they do not value them."],
  dissent: [
    {
      agent_id: "devils_advocate",
      opinion: "The vote is being held before any owner has paid, so the council is approving a guess.",
      why_it_matters: "If this is right, the service has no buyers at any price. The 21-day test exists to answer it.",
    },
  ],
  key_risks: [
    { risk: "Owners like the idea but will not pay.", likelihood: "high", impact: "high", mitigation: "Count only advance payments, and stop at day 21 without three." },
    { risk: "Monthly care clients cancel.", likelihood: "medium", impact: "medium", mitigation: "Price setup so that it is worthwhile on its own." },
    { risk: "One demanding client uses up the spare hours.", likelihood: "medium", impact: "medium", mitigation: "Put what is included in writing and charge for extras." },
  ],
  required_resources: [
    { resource: "Money", detail: "₹6,000 for the test, ₹14,000 more after it passes, ₹30,000 held back." },
    { resource: "Time", detail: "10 hours a week, with 2 fixed hours for selling." },
    { resource: "Tools", detail: "The phone you have, a small tripod and a free design app." },
  ],
  roadmap: [
    { phase: "Test", timeframe: "Days 1 to 21", goal: "Three advance payments from 30 shops for under ₹6,000.", actions: ["Do one shop free and time it", "Make a one-page before-and-after sheet", "Pitch 30 shops"] },
    { phase: "Deliver", timeframe: "Days 22 to 45", goal: "Three finished shops, three honest reviews.", actions: ["Complete the paid setups", "Offer monthly care", "Record every repeated question"] },
    { phase: "Steady", timeframe: "Days 46 to 90", goal: "Two new shops a month and six on monthly care.", actions: ["Ask each client for one introduction", "Raise the price if more than half say yes", "Review the question list for a first template"] },
  ],
  success_metrics: [
    { metric: "Advance payments", target: "3 of ₹1,500", by_when: "Day 21" },
    { metric: "Monthly care clients", target: "6", by_when: "Day 90" },
    { metric: "Hours for one setup", target: "5 or fewer", by_when: "Day 45" },
  ],
  stop_conditions: [
    "Fewer than three advance payments by day 21.",
    "₹6,000 spent before the third payment.",
    "A setup still takes more than eight hours after the third client.",
  ],
  next_actions: [
    { action: "Move ₹30,000 to a separate account.", when: "Today" },
    { action: "Check 30 nearby shops on a map app and note what is missing.", when: "Within 48 hours" },
    { action: "Set up one shop free for someone you know, and time each step.", when: "This week" },
  ],
  information_needed: ["Whether owners will pay in advance", "How long one setup really takes"],
  human_verification: ["Ask a tax professional which registrations apply to you at this income.", "Check current prices before buying any tool."],
  confidence: 0.68,
  majority_note: null,
};

const plan: PlanOutput = {
  statement: "Ten hours a week for ninety days. The first three weeks only answer one question: will a shop owner pay in advance?",
  tasks: [
    { key: "T1", name: "Set aside ₹30,000", description: "Move it to an account you do not use for this project. The test can then never cost more than you planned.", priority: "critical", owner: "You", due_in_days: 1, depends_on: [], external_action: false, success_check: "₹30,000 sits in a separate account." },
    { key: "T2", name: "Check 30 nearby shops online", description: "For each, note whether the map pin, opening hours, photos and WhatsApp catalogue exist. About 3 hours.", priority: "critical", owner: "You", due_in_days: 2, depends_on: [], external_action: false, success_check: "A list of 30 shops with what each one is missing." },
    { key: "T3", name: "Set up one shop free and time it", description: "Pick someone you know. Write down minutes for photos, listing, catalogue and explaining it.", priority: "high", owner: "You", due_in_days: 6, depends_on: ["T2"], external_action: true, success_check: "One finished shop and a time for each step." },
    { key: "T4", name: "Make the before-and-after page", description: "One page: the free shop before and after, what is included, ₹2,500, and ₹1,500 to start.", priority: "high", owner: "You", due_in_days: 8, depends_on: ["T3"], external_action: false, success_check: "A stranger can say what you sell after ten seconds." },
    { key: "T5", name: "Print the page and buy a tripod", description: "Stay inside the ₹6,000 test limit and keep the bills.", priority: "medium", owner: "You", due_in_days: 9, depends_on: ["T4"], external_action: true, success_check: "Bought, with bills saved and spending noted." },
    { key: "T6", name: "Pitch the first 15 shops", description: "Go at a quiet hour. Show the page, ask for ₹1,500 to start, and write down the exact reason for each no.", priority: "critical", owner: "You", due_in_days: 14, depends_on: ["T5"], external_action: true, success_check: "15 shops asked, answers written down." },
    { key: "T7", name: "Fix the pitch and approach 15 more", description: "Change one thing only, based on the most common no.", priority: "critical", owner: "You", due_in_days: 20, depends_on: ["T6"], external_action: true, success_check: "30 shops asked in total." },
    { key: "T8", name: "Decide: continue or stop", description: "Three advance payments and under ₹6,000 spent means continue. Anything else means stop and keep the money.", priority: "critical", owner: "You", due_in_days: 21, depends_on: ["T7"], external_action: false, success_check: "The decision is written down with the numbers." },
    { key: "T9", name: "Ask a tax professional about registration", description: "Ask what applies at your expected income and what records to keep.", priority: "high", owner: "Tax professional", due_in_days: 28, depends_on: ["T8"], external_action: true, success_check: "A clear answer in writing." },
    { key: "T10", name: "Deliver the first three setups", description: "Follow your timed steps. Ask for an honest review when each one is done.", priority: "high", owner: "You", due_in_days: 42, depends_on: ["T8"], external_action: true, success_check: "Three owners confirm that it works." },
    { key: "T11", name: "Offer monthly care to each client", description: "₹800 for updated photos, prices and replies to reviews. Note who says no and why.", priority: "medium", owner: "You", due_in_days: 45, depends_on: ["T10"], external_action: true, success_check: "Every client has been asked." },
    { key: "T12", name: "Review day 90 and choose the next step", description: "Compare hours, income and cancellations with the plan. Look at the list of repeated questions for a first template.", priority: "medium", owner: "You", due_in_days: 90, depends_on: ["T11"], external_action: false, success_check: "One page with numbers and a decision." },
  ],
};

const budget: BudgetContent = {
  statement: "Three months of running the service, with the test limit kept separate from the money that follows it.",
  title: "Three-month budget",
  currency: "INR",
  months: 3,
  available: 50000,
  lines: [
    { item: "Printed before-and-after pages", category: "Test", frequency: "one_time", quantity: 100, unit_cost: 12, basis: "Estimate. Ask two local print shops.", essential: true },
    { item: "Phone tripod and light", category: "Test", frequency: "one_time", quantity: 1, unit_cost: 1500, basis: "Estimate. Compare prices before buying.", essential: true },
    { item: "Local travel during the test", category: "Test", frequency: "one_time", quantity: 15, unit_cost: 100, basis: "Estimate of 15 trips at ₹100.", essential: true },
    { item: "Test contingency", category: "Test", frequency: "one_time", quantity: 1, unit_cost: 1800, basis: "Brings the test to its ₹6,000 limit.", essential: true },
    { item: "Mobile data and calls", category: "Running costs", frequency: "monthly", quantity: 1, unit_cost: 400, basis: "Estimate. Use your current plan's price.", essential: true },
    { item: "Travel to clients", category: "Running costs", frequency: "monthly", quantity: 6, unit_cost: 100, basis: "Estimate of 6 trips a month.", essential: true },
    { item: "Design app", category: "Running costs", frequency: "monthly", quantity: 1, unit_cost: 200, basis: "Start with a free version. Pay only if it slows you down.", essential: false },
    { item: "Tax advice", category: "Compliance", frequency: "one_time", quantity: 1, unit_cost: 2500, basis: "Estimate for one consultation. Ask for the fee first.", essential: true },
  ],
  assumptions: ["All prices are estimates to check before spending.", "The person's own time is not costed.", "Nothing outside the Test category is spent before day 21."],
};

const projection: ProjectionContent = {
  statement: "One unit is one paid shop setup. Monthly care is left out, so these figures are lower than the full plan.",
  title: "Setup income over 12 months",
  currency: "INR",
  unit: "shop setup",
  months: 12,
  scenarios: {
    worst: { price: 2000, units_first_month: 1, monthly_growth_percent: 0, max_units: 4, variable_cost: 200, fixed_costs: 1200, startup_cost: 8500, rationale: "Owners bargain the price down and only one says yes each month." },
    expected: { price: 2500, units_first_month: 2, monthly_growth_percent: 8, max_units: 4, variable_cost: 200, fixed_costs: 1200, startup_cost: 8500, rationale: "Two setups a month, growing slowly through introductions." },
    best: { price: 3000, units_first_month: 3, monthly_growth_percent: 12, max_units: 5, variable_cost: 200, fixed_costs: 1200, startup_cost: 8500, rationale: "Good reviews support a higher price. The person's hours are the limit." },
  },
  assumptions: ["A setup takes 7 hours including selling, so 5 a month is the most that fits.", "Startup cost is the ₹6,000 test plus ₹2,500 for tax advice.", "Tax is not included."],
};

type Section = DocumentContent["sections"][number];
const section = (heading: string, parts: Partial<Omit<Section, "heading">>): Section => ({ heading, paragraphs: [], bullets: [], table: null, code: null, ...parts });

const documents: Partial<Record<DeliverableType, DocumentContent>> = {
  business_model: {
    statement: "How the service creates value, what it earns and what has to be true.",
    title: "Business model: online setup for local shops",
    sections: [
      section("The customer", { paragraphs: ["The owner of a small shop within a few kilometres of you, who sells well in person and is hard to find on a phone. They decide alone, at the counter, and they are busy."] }),
      section("The offer", { bullets: ["Map listing with the right pin, hours, category and phone number", "20 clear product photos", "A WhatsApp catalogue with prices", "Ten minutes of teaching, plus a one-page guide", "Two small corrections within 14 days. Anything more is priced separately"] }),
      section("Money", { table: { columns: ["Item", "Amount", "Note"], rows: [["Setup", "₹2,500", "₹1,500 before work starts, the rest on completion"], ["Monthly care", "₹800", "Optional. Photos, prices and review replies"], ["Cost for each setup", "About ₹200", "Travel and printing"], ["Fixed costs", "About ₹1,200 a month", "Data, travel and tools"]] } }),
      section("Compared with what they do today", { table: { columns: ["Choice", "Cost", "Effort for the owner", "Result"], rows: [["Do nothing", "₹0", "None", "Hard to find"], ["Do it themselves", "₹0", "Several evenings", "Often left half finished"], ["A family member helps", "₹0", "Asking favours", "Depends on the person"], ["This service", "₹2,500", "One visit", "Finished within a week"]] } }),
      section("Riskiest assumption", { paragraphs: ["That an owner who has ignored a free listing for years will pay for a finished one. The 21-day test answers this before anything else is built."] }),
    ],
    assumptions: ["Prices are starting points to test, not market rates.", "The comparison describes typical behaviour and has not been measured."],
  },
  validation_checklist: {
    statement: "Three weeks of tests with pass and fail lines set before they start.",
    title: "21-day demand test",
    sections: [
      section("Tests", { table: { columns: ["Test", "How", "Cost", "Days", "Pass", "Fail"], rows: [["Is the problem common?", "Check 30 shops on a map app", "₹0", "2", "15 or more have clear gaps", "Fewer than 8"], ["Can you deliver?", "Set up one shop free and time it", "₹300", "4", "8 hours or fewer", "More than 12 hours"], ["Will they pay?", "Ask 30 owners for ₹1,500 in advance", "Up to ₹5,700", "12", "3 or more pay", "Fewer than 3 pay"]] } }),
      section("Questions to ask owners", { bullets: ["How did your last new customer find you?", "When did you last change your listing or photos? What made you do it?", "What have you tried to get more customers in the past year?", "What did you pay for it, and was it worth it?", "Who looks after your phone and WhatsApp for the shop?", "If this were finished by Friday, what would change for you?"] }),
      section("When to stop", { paragraphs: ["Stop if fewer than three owners pay in advance by day 21, or if ₹6,000 is spent first. Compliments, promises and requests to come back later do not count."] }),
    ],
    assumptions: ["Three out of thirty is a judgement, not an industry figure."],
  },
  acquisition_strategy: {
    statement: "Three ways to find shops without paying for ads, in the order to try them.",
    title: "Finding the first ten shops",
    sections: [
      section("Channels in order", { table: { columns: ["Channel", "First step", "Hours a week", "Measure", "Drop it when"], rows: [["Walk in", "Visit 8 shops at a quiet hour", "2", "Payments for each 10 visits", "Under 1 in 20 after 40 visits"], ["Introductions", "Ask each happy client for one name", "0.5", "Names received", "No names after 5 clients"], ["Local groups", "Show one before-and-after a week", "0.5", "Messages received", "No messages after 6 posts"]] } }),
      section("What to say at the counter", { paragraphs: ["\"I looked for your shop on my phone and the map sent me to the next street. I fix that. Here is a shop I did last week. I can have yours done by Friday. It is ₹2,500, and ₹1,500 to start. Shall I take the first photo now?\""] }),
      section("If they say", { bullets: ["\"Too expensive\": ask what a new regular customer is worth to them in a month, then wait.", "\"My nephew does it\": ask to see it. If it is good, thank them and leave.", "\"Come later\": ask for a day and time. Without one, count it as a no."] }),
    ],
    assumptions: ["Visits work better at quiet hours. Check when that is in your market."],
  },
  roadmap_90: {
    statement: "Ninety days at ten hours a week, with a decision at the end of each month.",
    title: "30/60/90-day roadmap",
    sections: [
      section("Days 1 to 30: prove it", { table: { columns: ["Action", "Hours", "Result"], rows: [["Check 30 shops", "3", "List of gaps"], ["One free setup", "8", "Timed process"], ["Before-and-after page", "3", "Pitch material"], ["Pitch 30 shops", "10", "Payments and reasons for no"], ["Start the first paid setups", "12", "Two shops under way"]] }, paragraphs: ["Total: 36 of about 43 hours. Gate at day 21: three advance payments and no more than ₹6,000 spent."] }),
      section("Days 31 to 60: deliver", { table: { columns: ["Action", "Hours", "Result"], rows: [["Finish three setups", "12", "Three reviews"], ["Offer monthly care", "2", "Two or three yeses"], ["Two new clients", "14", "Income of ₹5,000"], ["Care and admin", "9", "Records up to date"]] }, paragraphs: ["Total: 37 hours. Gate at day 60: a setup takes 5 hours or fewer, or the price goes up."] }),
      section("Days 61 to 90: settle", { table: { columns: ["Action", "Hours", "Result"], rows: [["Two new clients", "14", "Income of ₹5,000"], ["Six care clients", "9", "Income of ₹4,800"], ["Review repeated questions", "3", "First template idea"], ["Admin and records", "6", "Clean accounts"]] }, paragraphs: ["Total: 32 hours. Gate at day 90: ₹8,000 or more left after costs means continue. Less means change one thing and review again in 30 days."] }),
    ],
    assumptions: ["Hours are estimates until the first setup has been timed."],
  },
};

export const DEMO_DELIVERABLES: DeliverableType[] = [...(Object.keys(documents) as DeliverableType[]), "budget", "revenue_projection"];

export function demoResponse(stage: string, round: number, agentId: string, name: string): unknown | null {
  switch (stage) {
    case "brief":
      return brief;
    case "independent_analysis":
      return analyses[agentId] ?? null;
    case "fault_lines":
      return faultLines;
    case "debate":
    case "right_of_reply":
      return debate[`${stage}:${round}:${agentId}`] ?? null;
    case "alternatives":
      return alternatives;
    case "ballot":
      return ballots[agentId] ?? null;
    case "verdict":
      return verdict;
    case "execution":
      if (name === "plan") return plan;
      if (name === "budget") return budget;
      if (name === "revenue_projection") return projection;
      return documents[name as DeliverableType] ?? null;
    default:
      return null;
  }
}
