/* Meridian · static configuration: countries, assumptions, asset classes, goals, glossary.
 *
 * IMPORTANT – every number below that is a *return, rate or inflation figure* is a long-run PLANNING
 * ASSUMPTION, not a market quote and not a forecast. Users can edit them in Profile → Assumptions.
 */
(function (M) {
  'use strict';
  const C = (M.cfg = {});

  /* ───────── region buckets used for equity allocation ───────── */
  C.REGIONS = {
    NA: { id: 'NA', label: 'North America', short: 'US & Canada', ret: 8.0, vol: 16, base: 50, funds: ['US', 'CA'] },
    EU: { id: 'EU', label: 'Europe', short: 'UK & Europe', ret: 7.0, vol: 17, base: 20, funds: ['EU', 'UK', 'DE'] },
    APAC: { id: 'APAC', label: 'Asia-Pacific', short: 'Japan, Australia, Hong Kong', ret: 6.5, vol: 17, base: 15, funds: ['JP', 'APAC', 'AU', 'SG', 'HK'] },
    IN: { id: 'IN', label: 'India', short: 'Indian equities', ret: 11.5, vol: 19, base: 10, funds: ['IN'] },
    EM: { id: 'EM', label: 'Emerging markets', short: 'Korea, Taiwan, Brazil', ret: 8.5, vol: 22, base: 5, funds: ['EM', 'BR', 'CN', 'KR', 'TW'] },
  };
  C.COUNTRY_BUCKET = { US: 'NA', CA: 'NA', GB: 'EU', DE: 'EU', FR: 'EU', NL: 'EU', CH: 'EU', IT: 'EU', ES: 'EU', SE: 'EU', DK: 'EU', JP: 'APAC', HK: 'APAC', AU: 'APAC', SG: 'APAC', KR: 'EM', TW: 'EM', IN: 'IN', BR: 'EM' };
  C.COUNTRY_NAME = { US: 'United States', CA: 'Canada', GB: 'United Kingdom', DE: 'Germany', FR: 'France', NL: 'Netherlands', CH: 'Switzerland', IT: 'Italy', ES: 'Spain', SE: 'Sweden', DK: 'Denmark', JP: 'Japan', HK: 'Hong Kong', AU: 'Australia', SG: 'Singapore', KR: 'South Korea', TW: 'Taiwan', IN: 'India', BR: 'Brazil' };

  /* ───────── where the user lives (drives currency, inflation, accounts, fund access) ───────── */
  C.COUNTRIES = {
    IN: { name: 'India', iso: 'IN', cur: 'INR', bucket: 'IN', infl: 5.0, cash: 6.5, bond: 7.0, gold: 8.5, re: 8.5, highDebt: 12, goldTilt: 4, homeBias: 5, access: ['IN', 'US'], income: 100000, swr: 3.5,
      accounts: ['EPF / VPF if you are salaried: safe, tax-efficient debt allocation', 'PPF: sovereign-backed, long lock-in, tax-advantaged', 'NPS: retirement-only, extra tax deduction, equity allowed', 'ELSS funds: tax-saving equity with a short lock-in', 'Equity held over 12 months gets lower long-term capital-gains tax'],
      emergencyHome: 'Keep it in a sweep-in FD, liquid fund or savings account: not in stocks.' },
    US: { name: 'United States', iso: 'US', cur: 'USD', bucket: 'NA', infl: 2.8, cash: 4.0, bond: 4.5, gold: 4.5, re: 7.0, highDebt: 9, goldTilt: 0, homeBias: 1.3, access: ['US'], income: 6000, swr: 3.8,
      accounts: ['401(k): always take the full employer match first', 'Roth / Traditional IRA: tax-advantaged long-term investing', 'HSA: triple tax advantage if you are eligible', 'Taxable brokerage: flexible once tax-advantaged room is used'],
      emergencyHome: 'Keep it in a high-yield savings account or money-market fund.' },
    GB: { name: 'United Kingdom', iso: 'GB', cur: 'GBP', bucket: 'EU', infl: 3.0, cash: 4.0, bond: 4.5, gold: 4.5, re: 6.5, highDebt: 9, goldTilt: 0, homeBias: 2.5, access: ['UCITS'], income: 3500, swr: 3.5,
      accounts: ['Workplace pension: take the full employer match', 'Stocks & Shares ISA: tax-free growth and withdrawals', 'SIPP: pension with tax relief on contributions', 'Lifetime ISA: first home or retirement, with a government bonus'],
      emergencyHome: 'Keep it in an easy-access savings account or cash ISA.' },
    EU: { name: 'Eurozone (DE, FR, NL…)', iso: 'DE', cur: 'EUR', bucket: 'EU', infl: 2.2, cash: 2.2, bond: 2.8, gold: 4.2, re: 5.5, highDebt: 8, goldTilt: 0, homeBias: 2.5, access: ['UCITS'], income: 3500, swr: 3.3,
      accounts: ['Employer / occupational pension schemes', 'Country-specific tax-advantaged retirement accounts', 'Use accumulating UCITS ETFs where your tax rules favour them'],
      emergencyHome: 'Keep it in an instant-access savings account.' },
    CA: { name: 'Canada', iso: 'CA', cur: 'CAD', bucket: 'NA', infl: 2.5, cash: 3.0, bond: 3.8, gold: 4.5, re: 6.5, highDebt: 9, goldTilt: 0, homeBias: 2.0, access: ['US'], income: 5500, swr: 3.6,
      accounts: ['TFSA: tax-free growth and withdrawals', 'RRSP: deduct contributions now, taxed on withdrawal', 'FHSA: first home with both deduction and tax-free withdrawal'],
      emergencyHome: 'Keep it in a high-interest savings account (a TFSA works well).' },
    AU: { name: 'Australia', iso: 'AU', cur: 'AUD', bucket: 'APAC', infl: 3.0, cash: 3.8, bond: 4.3, gold: 4.8, re: 6.5, highDebt: 9, goldTilt: 0, homeBias: 2.5, access: ['US'], income: 6500, swr: 3.6,
      accounts: ['Superannuation: concessional contributions are taxed lightly', 'Offset account: acts like a guaranteed return equal to your loan rate'],
      emergencyHome: 'Keep it in a high-interest savings account or mortgage offset.' },
    SG: { name: 'Singapore', iso: 'SG', cur: 'SGD', bucket: 'APAC', infl: 2.0, cash: 2.5, bond: 3.0, gold: 4.2, re: 5.5, highDebt: 8, goldTilt: 0, homeBias: 1.8, access: ['US'], income: 5500, swr: 3.5,
      accounts: ['CPF: top-ups to SA / RA earn government-set rates', 'SRS: tax deduction on contributions', 'T-bills and SSB: government-backed savings'],
      emergencyHome: 'Keep it in a high-yield savings account or T-bills.' },
    AE: { name: 'United Arab Emirates', iso: 'AE', cur: 'AED', bucket: null, infl: 2.5, cash: 4.0, bond: 4.5, gold: 4.5, re: 6.5, highDebt: 9, goldTilt: 1, homeBias: 1, access: ['US'], income: 18000, swr: 3.6,
      accounts: ['No personal income tax, so there is no tax wrapper to optimise', 'End-of-service gratuity is not an investment plan. Build your own', 'US-listed ETFs are accessible through many UAE brokers'],
      emergencyHome: 'Keep it in a high-yield savings account or money-market fund.' },
    JP: { name: 'Japan', iso: 'JP', cur: 'JPY', bucket: 'APAC', infl: 2.0, cash: 0.5, bond: 1.5, gold: 3.5, re: 4.5, highDebt: 6, goldTilt: 0, homeBias: 2.5, access: ['US'], income: 350000, swr: 3.3,
      accounts: ['NISA: tax-free investment gains and dividends', 'iDeCo: retirement account with a tax deduction'],
      emergencyHome: 'Keep it in an ordinary deposit account.' },
    OTHER: { name: 'Other (USD)', iso: null, cur: 'USD', bucket: null, infl: 3.0, cash: 3.5, bond: 4.5, gold: 4.5, re: 6.5, highDebt: 10, goldTilt: 0, homeBias: 1, access: ['US'], income: 4000, swr: 3.5,
      accounts: ['Check local tax-advantaged retirement and savings accounts', 'Use the lowest-cost broker available to you'],
      emergencyHome: 'Keep it in a high-yield savings account.' },
  };

  /* ───────── asset classes ───────── */
  C.ASSETS = {
    equity: { id: 'equity', label: 'Stocks & equity funds', short: 'Equity', color: 'var(--c1)', ret: null, vol: null, blurb: 'The growth engine: ownership of businesses.' },
    bonds: { id: 'bonds', label: 'Bonds & deposits', short: 'Bonds', color: 'var(--c2)', blurb: 'Stability and income: lending to governments and banks.' },
    gold: { id: 'gold', label: 'Gold', short: 'Gold', color: 'var(--c3)', blurb: 'The crisis hedge: it has zig-zagged when stocks fall.' },
    realestate: { id: 'realestate', label: 'Real estate', short: 'Real estate', color: 'var(--c4)', blurb: 'Rental income and inflation protection, via listed REITs.' },
    crypto: { id: 'crypto', label: 'Crypto', short: 'Crypto', color: 'var(--c5)', blurb: 'A small, speculative satellite.' },
    cash: { id: 'cash', label: 'Cash & liquid', short: 'Cash', color: 'var(--c6)', blurb: 'Money you need soon: safe and instantly available.' },
  };
  C.ASSET_ORDER = ['equity', 'bonds', 'gold', 'realestate', 'crypto', 'cash'];
  C.VOL = { cash: 0.5, bonds: 5.5, gold: 15, realestate: 17, crypto: 65 };
  C.CRYPTO_RET = 10;
  // correlation order: cash, bonds, equity, gold, realestate, crypto
  C.CORR_ORDER = ['cash', 'bonds', 'equity', 'gold', 'realestate', 'crypto'];
  C.CORR = [
    [1.00, 0.00, 0.00, 0.00, 0.00, 0.00],
    [0.00, 1.00, 0.15, 0.20, 0.35, 0.05],
    [0.00, 0.15, 1.00, 0.05, 0.75, 0.35],
    [0.00, 0.20, 0.05, 1.00, 0.10, 0.15],
    [0.00, 0.35, 0.75, 0.10, 1.00, 0.25],
    [0.00, 0.05, 0.35, 0.15, 0.25, 1.00],
  ];

  /* ───────── stress scenarios: approximate peak-to-trough moves for each asset class ───────── */
  C.SCENARIOS = [
    { id: 'gfc', name: '2008 financial crisis', span: '2007 – 2009', blurb: 'Banks fail, credit freezes, stocks halve.', shock: { equity: -50, bonds: 5, gold: 25, realestate: -60, crypto: -75, cash: 1 } },
    { id: 'dotcom', name: 'Dot-com bust', span: '2000 – 2002', blurb: 'Tech valuations collapse; bonds and property hold up.', shock: { equity: -45, bonds: 15, gold: 10, realestate: 20, crypto: -80, cash: 4 } },
    { id: 'covid', name: 'COVID crash', span: 'Feb – Mar 2020', blurb: 'The fastest bear market on record. It recovered within months.', shock: { equity: -34, bonds: -3, gold: -3, realestate: -40, crypto: -50, cash: 0 } },
    { id: 'rates', name: 'Inflation & rate shock', span: '2022', blurb: 'Stocks and bonds fall together as rates jump.', shock: { equity: -25, bonds: -17, gold: -4, realestate: -32, crypto: -65, cash: 1 } },
    { id: 'stag', name: 'Stagflation', span: '1970s-style', blurb: 'High inflation, weak growth: hard on bonds, good for gold.', shock: { equity: -35, bonds: -20, gold: 60, realestate: -25, crypto: -50, cash: -3 } },
  ];

  /* ───────── answer options ───────── */
  C.EMPLOYMENT = [
    { id: 'salaried', label: 'Salaried', desc: 'Steady monthly pay', stab: 90, months: 4 },
    { id: 'selfemployed', label: 'Self-employed', desc: 'Business or practice', stab: 55, months: 8 },
    { id: 'variable', label: 'Variable income', desc: 'Freelance, commission, gig', stab: 40, months: 6 },
    { id: 'retired', label: 'Retired', desc: 'Pension or portfolio income', stab: 60, months: 6 },
  ];
  C.HOME = [
    { id: 'own', label: 'I own my home' },
    { id: 'rent', label: 'I rent' },
    { id: 'family', label: 'I live with family' },
  ];
  C.GOALS = {
    retire: { id: 'retire', label: 'Retire comfortably', icon: 'sunset', desc: 'Build a corpus that replaces your salary.', horizon: 25, targetLabel: 'Retirement corpus (today’s money)', targetHint: 'Leave blank and we’ll estimate it from your expenses.' },
    wealth: { id: 'wealth', label: 'Grow my wealth', icon: 'trend', desc: 'Long-term growth with no fixed date.', horizon: 15, targetLabel: 'Wealth target (today’s money)', targetHint: 'Optional: shows your odds of getting there.' },
    home: { id: 'home', label: 'Buy a home', icon: 'home', desc: 'Save a down payment by a fixed date.', horizon: 5, targetLabel: 'Down payment needed (today’s money)', targetHint: 'The amount you need in the bank on purchase day.' },
    education: { id: 'education', label: 'Fund education', icon: 'cap', desc: 'A child’s or your own studies.', horizon: 10, targetLabel: 'Education cost (today’s money)', targetHint: 'Tuition and living costs for the whole course.' },
    income: { id: 'income', label: 'Earn passive income', icon: 'coins', desc: 'Regular payouts from your portfolio.', horizon: 12, targetLabel: 'Monthly income wanted (today’s money)', targetHint: 'We’ll work out the portfolio size needed to pay it.' },
    safety: { id: 'safety', label: 'Protect my capital', icon: 'shield', desc: 'Beat inflation with minimal risk.', horizon: 5, targetLabel: 'Amount to protect', targetHint: 'Optional.' },
  };
  C.REACTION = [
    { v: 0, label: 'Sell everything', desc: 'I would sell it all to stop the losses.', maxDD: 8 },
    { v: 25, label: 'Sell some', desc: 'I would cut my exposure to sleep better.', maxDD: 14 },
    { v: 50, label: 'Hold steady', desc: 'I would do nothing and wait for recovery.', maxDD: 24 },
    { v: 75, label: 'Buy a little more', desc: 'Lower prices are an opportunity.', maxDD: 34 },
    { v: 100, label: 'Buy a lot more', desc: 'Falls are sales. I’d invest as much as I can.', maxDD: 46 },
  ];
  C.EXPERIENCE = [
    { id: 0, label: 'New to investing', desc: 'Mostly savings & deposits so far' },
    { id: 1, label: 'Some experience', desc: 'Funds or SIPs for a few years' },
    { id: 2, label: 'Experienced', desc: 'Comfortable with stocks and volatility' },
  ];
  C.STYLE = [
    { id: 'growth', label: 'Growth', desc: 'Reinvest everything; maximise long-term value' },
    { id: 'balanced', label: 'Balanced', desc: 'A mix of growth and steady payouts' },
    { id: 'income', label: 'Income', desc: 'Dividends and interest matter most' },
  ];
  C.REGION_CHOICES = [
    { id: 'home', label: 'My home market' },
    { id: 'NA', label: 'US & Canada' },
    { id: 'EU', label: 'Europe & UK' },
    { id: 'APAC', label: 'Asia-Pacific' },
    { id: 'IN', label: 'India' },
    { id: 'EM', label: 'Emerging markets' },
    { id: 'global', label: 'Global mix' },
  ];
  C.ASSET_CHOICES = [
    { id: 'funds', label: 'Index funds & ETFs', desc: 'Low-cost, instantly diversified' },
    { id: 'stocks', label: 'Individual stocks', desc: 'Hand-picked companies' },
    { id: 'bonds', label: 'Bonds & deposits', desc: 'FDs, government bonds' },
    { id: 'gold', label: 'Gold', desc: 'ETFs and bonds' },
    { id: 'realestate', label: 'Real estate', desc: 'REITs and property' },
    { id: 'crypto', label: 'Crypto', desc: 'Small speculative slice' },
  ];
  C.VALUES = [
    { id: 'tobacco', label: 'Tobacco', flag: 1 },
    { id: 'alcohol', label: 'Alcohol', flag: 2 },
    { id: 'gambling', label: 'Gambling', flag: 4 },
    { id: 'weapons', label: 'Defence & weapons', flag: 8 },
    { id: 'fossil', label: 'Oil, gas & coal', flag: 16 },
  ];

  /* ───────── instruments that are not tradeable tickers ───────── */
  const GEN_BOND = [
    { name: 'Government bonds or treasury bills', why: 'Sovereign-backed; the lowest default risk available.' },
    { name: 'Term deposits / certificates of deposit', why: 'Fixed rate for a fixed term; ladder maturities for liquidity.' },
    { name: 'Money-market fund', why: 'Daily liquidity with a yield close to the policy rate.' },
  ];
  C.CATALOG = {
    bonds: {
      IN: [
        { name: 'Bank & small-finance-bank Fixed Deposits (ladder 1–5 years)', why: 'Guaranteed rate, simple. Ladder maturities so some money is always about to unlock.' },
        { name: 'PPF: Public Provident Fund', why: 'Sovereign-backed, tax-advantaged, 15-year lock-in. Excellent for long-term safe money.' },
        { name: 'Government securities via RBI Retail Direct', why: 'Buy G-Secs and T-bills directly with no intermediary.' },
        { name: 'Liquid / short-duration debt funds', why: 'Better post-tax flexibility than FDs for money needed within 1–3 years.' },
      ],
      US: [
        { name: 'Treasury bills, notes & TIPS via TreasuryDirect or your broker', why: 'Government-backed; interest is exempt from state tax.' },
        { name: 'High-yield savings & CDs', why: 'FDIC-insured, ladder CDs for rate certainty.' },
        { name: 'I-Bonds', why: 'Inflation-linked savings bond with annual purchase limits.' },
      ],
      GB: [
        { name: 'Gilts (UK government bonds)', why: 'Low-coupon gilts can be tax-efficient for higher-rate taxpayers.' },
        { name: 'Cash ISA / easy-access & fixed-term savings', why: 'Protected by the FSCS up to the limit; compare rates.' },
        { name: 'NS&I products', why: 'Government-backed savings with no limit on protection.' },
      ],
      EU: [
        { name: 'Euro-area government bonds / Bunds', why: 'The benchmark safe asset in euros.' },
        { name: 'Fixed-term deposits & instant-access savings', why: 'Covered by deposit-guarantee schemes up to the statutory limit.' },
        { name: 'Euro money-market funds', why: 'Daily liquidity and a yield that follows ECB rates.' },
      ],
      DEFAULT: GEN_BOND,
    },
    gold: {
      IN: [
        { name: 'Gold ETFs (below)', why: 'Pure gold price exposure with no making charges; exchange-traded and liquid.' },
        { name: 'Sovereign Gold Bonds (secondary market)', why: 'Adds ~2.5% interest on top of gold price. New issues have been paused, so check availability.' },
        { name: 'Physical coins or bars (not jewellery)', why: 'Only for the portion you want to hold in hand; mind purity, storage and resale spread.' },
      ],
      DEFAULT: [
        { name: 'Physically-backed gold ETFs (below)', why: 'Direct exposure to the gold price with low fees.' },
        { name: 'Allocated bullion or coins', why: 'Holds value outside the financial system; storage and premiums apply.' },
      ],
    },
    realestate: {
      IN: [
        { name: 'Listed REITs (picked below)', why: 'Rental income from offices and malls for a few thousand rupees. No tenants, no stamp duty.' },
        { name: 'Physical property: only if you can pay in cash', why: 'High ticket, illiquid, concentrated. Consider it after your financial core is built.' },
      ],
      DEFAULT: [
        { name: 'Listed REITs & real-estate ETFs (below)', why: 'Property income and inflation protection without managing property.' },
        { name: 'Physical property: only if affordable without heavy leverage', why: 'High ticket, illiquid, concentrated in one location.' },
      ],
    },
    crypto: {
      DEFAULT: [
        { name: 'Spot Bitcoin / Ether ETFs where available', why: 'Regulated wrapper with no wallet management.' },
        { name: 'Large regulated exchange (Bitcoin & Ether only)', why: 'Self-custody adds risk; keep size small and never borrow to buy.' },
      ],
    },
    cash: {
      DEFAULT: [{ name: 'Savings account, sweep FD or money-market fund', why: 'Instantly available; this is your emergency and short-term bucket.' }],
    },
  };

  /* ───────── glossary (plain-language, shown as hover / tap tooltips) ───────── */
  C.GLOSSARY = {
    'risk score': 'A 1–10 number combining how much risk you can afford (time, income, buffer) with how much you can stomach. We use the lower of the two as the anchor.',
    'risk capacity': 'How much loss your finances can absorb without derailing your life: driven by time horizon, income stability, savings buffer and dependants.',
    'risk tolerance': 'How much volatility you can emotionally live with without panic-selling.',
    'emergency fund': 'Cash kept for job loss, medical bills or repairs: so you never have to sell investments at a bad time.',
    'savings rate': 'The share of your income left after expenses and loan payments.',
    'debt-to-income': 'Monthly loan payments divided by monthly income. Under 20% is comfortable; over 40% is stressed.',
    'volatility': 'How much a price bounces around in a year (standard deviation). 15% means a typical year moves roughly ±15%.',
    'drawdown': 'The fall from a peak to the next low point. “Max drawdown” is the worst such fall in the period.',
    'beta': 'Sensitivity to its home market. Beta 1.3 means it tends to move 30% more than the market; 0.7 means 30% less.',
    'p/e': 'Price ÷ earnings per share. How many years of current profit you pay for. Lower can mean cheaper (or slower growth).',
    'p/b': 'Price ÷ book value per share. Mostly useful for banks and asset-heavy companies.',
    'roe': 'Return on equity: profit as a percentage of shareholders’ capital. High and stable is a hallmark of quality.',
    'dividend yield': 'Annual dividends ÷ share price. A very high yield can signal trouble, so we check payout sustainability.',
    'payout ratio': 'The share of profits paid out as dividends. Above ~90% is hard to sustain.',
    'debt/equity': 'Borrowings relative to shareholders’ capital. Lower means a sturdier balance sheet.',
    'momentum': 'Stocks that have risen over the past 6–12 months (skipping the latest month) tend to keep outperforming for a while.',
    'quality': 'Profitable, efficient, low-debt companies with durable margins.',
    'value': 'Stocks priced cheaply relative to earnings and assets.',
    'growth': 'Companies growing sales and earnings faster than peers.',
    'low volatility': 'Steadier stocks that fall less in bad markets.',
    'income': 'Companies paying sustainable, above-average dividends.',
    'expense ratio': 'The annual fee a fund charges. A 0.05% fee costs ₹50 a year per ₹1 lakh invested.',
    'etf': 'Exchange-traded fund: a basket of many securities that you buy like a single share.',
    'sip': 'Systematic investment plan: investing a fixed amount every month regardless of market level.',
    'reit': 'A company that owns income-producing property and must pay out most of its rent as dividends.',
    'monte carlo': 'We simulate thousands of possible futures using the portfolio’s expected return and volatility, then show the spread: not a single prediction.',
    'step-up': 'Raising your monthly investment each year, usually in line with your pay rises.',
    'real return': 'Return after removing inflation: what your money can actually buy.',
    'withdrawal rate': 'The share of your portfolio you can spend each year in retirement while expecting it to last.',
    'rebalancing': 'Selling what has grown beyond its target and buying what has lagged, to keep your risk level steady.',
    'avalanche': 'Paying off the highest-interest debt first. It minimises total interest.',
    'snowball': 'Paying off the smallest balance first. Less efficient but motivating.',
    'liquidity': 'How quickly you can turn an investment into cash at a fair price.',
    'fit score': 'How well an investment matches your profile, from 0–100, based on factor weights set by your risk level, style and goal.',
  };

  /* ───────── factor metadata ───────── */
  C.FACTORS = [
    { id: 'fQ', key: 'quality', label: 'Quality', desc: 'Profitability, margins and balance-sheet strength' },
    { id: 'fV', key: 'value', label: 'Value', desc: 'Price relative to earnings and book value' },
    { id: 'fG', key: 'growth', label: 'Growth', desc: 'Revenue and earnings growth' },
    { id: 'fM', key: 'momentum', label: 'Momentum', desc: '6–12 month price trend' },
    { id: 'fL', key: 'low volatility', label: 'Stability', desc: 'Lower volatility, beta and drawdown' },
    { id: 'fY', key: 'income', label: 'Income', desc: 'Sustainable dividend yield' },
  ];

  C.DISCLAIMER = 'Educational tool, not a licensed adviser or personal advice. Projections are ranges based on historical data; markets can fall and past performance does not guarantee future results.';
})((window.Meridian = window.Meridian || {}));
