# Loan Calculator

A static, zero-dependency loan amortization calculator and repayment ledger converted from an Excel financial model. Calculate periodic payments, model extra principal payments, track remaining balance, and export schedules directly from the browser.

> **Live Demo:** https://loan-calcu-eight.vercel.app/

---

## Features

- **Excel-Compatible Amortization Engine:** Implements standard `PMT`, `IPMT`, and `PPMT` formulas with zero-interest handling and automatic final-payment adjustment to prevent overpayment.
- **Loan Configuration:** Set principal amount, annual interest rate, loan term (1–50 years), first payment date, optional lender reference, and payment frequency (Monthly, Semi-monthly, Bi-weekly, Weekly, or Custom 60/yr).
- **Multi-Currency Display:** Switch formatting between **BDT (৳)**, **USD ($)**, **EUR (€)**, **GBP (£)**, and **INR (₹)** without resetting terms.
- **Extra Principal Modeling:** Add extra principal payments on early periods in the sidebar or inline on any row in the Payment schedule table to recalculate payoff count, saved periods, and total interest.
- **Summary & Visualizations:**
  - Compact summary cards for scheduled payment, total interest, extra payments, scheduled count, and actual count (with periods saved vs scheduled).
  - **Balance over time:** Line/area chart tracking remaining principal across payment periods.
  - **Payment breakdown:** Doughnut chart with principal share and a synced tabular legend.
- **Filterable Payment Schedule:** View all payments, isolate periods with extra payments, or filter dynamically by loan year based on the selected payment frequency.
- **Export & Print:** Download the schedule and loan summary as **CSV**, print with a dedicated print stylesheet, or save as **PDF** via the browser print dialog.
- **Responsive & Accessible:** Adapts across desktop, tablet, and mobile viewports with keyboard shortcuts (`Enter` to calculate, `Esc` to close dialogs) and `prefers-reduced-motion` support.

---

## Tech Stack

- **HTML5** — Semantic layout and accessible form controls
- **CSS3** — Custom properties, Grid/Flexbox layout, tabular numeric styling, and print media rules
- **Vanilla JavaScript (ES6 Modules)** — Modular calculation, schedule, chart, and app controllers
- **Chart.js (v4.5.0)** — Canvas visualizations via CDN
- **Google Fonts** — `Inter` (400, 500, 600) and `JetBrains Mono` (400, 500)

---

## Project Structure

```text
Loan-Calcu/
├── loan-calculator/
│   ├── index.html          # Main layout (Calculator, Payment schedule, About)
│   ├── css/
│   │   └── style.css       # Graphite light ledger styling and print rules
│   └── js/
│       ├── app.js          # App state, form handling, navigation, shortcuts
│       ├── calculator.js   # Core amortization formulas (PMT, IPMT, PPMT)
│       ├── charts.js       # Balance and breakdown Chart.js controllers
│       └── schedule.js     # Table rendering, year filtering, CSV/PDF export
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
