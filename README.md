# Loan Calculator

A static, zero-dependency loan amortization calculator and repayment ledger built with vanilla HTML, CSS, and ES6 JavaScript. Enter your loan terms (or pick a preset), model recurring or one-off extra principal payments, see how much interest and time you save in real time, and export the full payment schedule directly from the browser.

> **Live Demo:** https://loan-calcu-eight.vercel.app/

![Loan Calculator — Private Bank Light Mode](./docs/screenshots/dashboard-light.png)

---

## What It Does

Borrowers often only see a single monthly payment number from a lender. This app shows the full picture before you commit:

- **How much each payment actually costs** — breaks every period into principal (equity) vs. interest (borrowing fee).
- **How extra payments change the outcome** — add a recurring extra amount per period or edit any individual row in the schedule to immediately see periods shaved off, interest saved, and your new payoff month.
- **Side-by-side comparison** — plots a dashed baseline curve against your accelerated balance and lets you switch to cumulative principal vs. interest paid over time.
- **Plain-language explanations** — click any **`i`** button beside a term or metric for a quick everyday definition and example.
- **Zero-backend sharing & records** — every scenario syncs to the URL query string and `localStorage`, and schedules export cleanly to CSV, print, or PDF.

---

## Screenshots

### Dark Mode & Extra-Payment Comparison
![Loan Calculator — Private Bank Dark Mode](./docs/screenshots/dashboard-dark.png)

### Cumulative Principal vs. Interest
![Loan Calculator — Cumulative View](./docs/screenshots/cumulative-light.png)

### Filterable Payment Schedule
![Loan Calculator — Amortization Schedule](./docs/screenshots/schedule-light.png)

### Interactive Loading Screen (2s)
Displays the calculator and `$` coin emblem for 2 seconds on launch — moves with your cursor, flips the coin on click/tap, and can be skipped anytime via **Skip** or `Esc`.

![Loan Calculator — Interactive Loading Screen](./docs/screenshots/loader.png)

---

## Features

- **Excel-Compatible Amortization Engine:** Implements `PMT`, `IPMT`, and `PPMT` formulas with zero-interest handling and automatic final-payment adjustment to prevent overpayment.
- **Interactive Controls:** Synced range sliders (loan amount, APR, term), **Personal / Auto / Home** presets scaled by currency, and live debounced recalculation.
- **Multi-Currency Display:** Switch formatting between **BDT (৳)**, **USD ($)**, **EUR (€)**, **GBP (£)**, and **INR (₹)** without resetting terms.
- **Recurring & Per-Period Extra Payments:** Apply a recurring extra amount to every period, override any individual period (including `0` to skip a period without double-counting), and track savings in both the summary cards and ratio strip.
- **Interactive Visualizations:**
  - **Balance over time / Cumulative paid:** Toggle between remaining principal (with optional dashed original-schedule baseline) and cumulative principal vs. interest.
  - **Payment breakdown:** Doughnut chart with principal share and synced tabular legend.
- **4 Live Palettes × Light / Dark Frosted Glass:** Switch between **Private Bank** (navy & gold), **Emerald Ledger**, **Warm Paper & Brass**, and **Cobalt Precision** — persisted in `localStorage` and mirrored in the header logo, favicon, ratio bar, and charts.
- **Accessible & Plain-Language UX:** 11 **`i`** glossary popovers, `aria-invalid` / `aria-describedby` field validation, focusable `role="alert"` error summary on failed submit, keyboard shortcuts (`Enter` to calculate, `Esc` to close dialogs/popovers), and `prefers-reduced-motion` / `prefers-reduced-transparency` support.
- **Export, Print & Share:** Copy a shareable scenario URL, export full schedules and summaries to **CSV**, print with a dedicated stylesheet, or save as **PDF**.

---

## Tech Stack

- **HTML5** — Semantic layout, native `<dialog>`, and accessible form/popover controls
- **CSS3** — Custom properties, 8 frosted-glass theme combinations, Grid/Flexbox, `tabular-nums lining-nums`, and print media queries
- **Vanilla JavaScript (ES6 Modules)** — Calculation, schedule, chart, persistence, URL sync, and UI controllers
- **Chart.js (v4.5.0)** — Canvas visualizations via CDN
- **Google Fonts** — `Newsreader` (headings & hero figure) and `Source Sans 3` (UI, tables & tabular numerals)

---

## Project Structure

```text
Loan-Calcu/
├── loan-calculator/
│   ├── index.html          # Main layout, loader, glossary popover, Calculator/Schedule/About
│   ├── css/
│   │   └── style.css       # Frosted glass themes (4 palettes × light/dark) & print rules
│   └── js/
│       ├── app.js          # State, presets, sliders, URL sync, glossary, loader, theme toggle
│       ├── calculator.js   # Core amortization engine (PMT, IPMT, PPMT, recurring extras)
│       ├── charts.js       # Balance, baseline, cumulative, and breakdown Chart.js controllers
│       └── schedule.js     # Table rendering, dynamic year filter, CSV/PDF export
├── docs/
│   └── screenshots/        # README preview screenshots
├── Lone calculator.xls     # Original Excel model
└── README.md
```

---

## Calculation Formulas

Let $P$ be the loan principal, $R$ be the annual interest rate (in percent), $Y$ be the loan period in years, and $m$ be the number of payments per year.

- **Periodic Interest Rate:**
  $$r = \frac{R}{100 \cdot m}$$

- **Total Scheduled Payments:**
  $$n = Y \cdot m$$

- **Scheduled Payment ($PMT$):**
  $$PMT = P \cdot \frac{r(1 + r)^n}{(1 + r)^n - 1}$$
  *(When $r = 0$, $PMT = \frac{P}{n}$.)*

- **Interest for Period $k$:**
  $$I_k = B_{k-1} \cdot r$$

- **Principal for Period $k$:**
  $$\text{Principal}_k = (PMT + \text{Extra}_k) - I_k$$

- **Ending Balance for Period $k$:**
  $$B_k = B_{k-1} - \text{Principal}_k$$

---

## Running Locally

Because the app uses native ES6 JavaScript modules (`<script type="module">`), serve `loan-calculator/` over a local HTTP server instead of opening `index.html` directly via `file://`.

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Washibro/Loan-Calcu.git
   cd Loan-Calcu
   ```

2. **Start a local server** (any option):
   - **Python:**
     ```bash
     python3 -m http.server 8000 --directory loan-calculator
     ```
   - **Node.js:**
     ```bash
     npx serve loan-calculator
     ```
   - **VS Code:** Right-click `loan-calculator/index.html` and select **Open with Live Server**.

3. Open `http://localhost:8000` (or the port shown in your terminal).

---

## Deployment

This is a static site with no build step.

### Vercel
1. Import `Washibro/Loan-Calcu` on [vercel.com](https://vercel.com).
2. Set **Root Directory** to `loan-calculator`.
3. Keep **Framework Preset** as `Other` with no build command, then click **Deploy**.

### GitHub Pages
Set the publishing source to serve the `loan-calculator/` folder (or copy its contents to the published branch/root).

---

## Disclaimer

This tool is for informational planning only. Verify final repayment terms with your lender or financial advisor.
