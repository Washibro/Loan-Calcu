/**
 * Loan Calculator - Main Application Controller
 * Coordinates form state, palettes, presets, sliders, URL sync, schedule, and charts
 */

import { LoanCalculator } from './calculator.js';
import { ScheduleManager } from './schedule.js';
import { ChartsManager } from './charts.js';

window.app = null;

const STORAGE_KEY = 'loan-calc-state';
const THEME_KEY = 'loan-calc-theme';
const PALETTE_KEY = 'loan-calc-palette';

const PALETTE_ICON_COLORS = {
    navy: ['#1e3a8a', '#fbbf24'],
    emerald: ['#046c4e', '#f87171'],
    brass: ['#14532d', '#fb923c'],
    cobalt: ['#1e40af', '#fb923c']
};

const CURRENCY_METRIC_IDS = new Set([
    'scheduled-payment',
    'total-early-payments',
    'total-interest'
]);

const FREQUENCY_LABELS = {
    12: 'Monthly',
    24: 'Semi-monthly',
    26: 'Bi-weekly',
    52: 'Weekly',
    60: 'Custom 60/yr'
};

const FIELD_LABELS = {
    'loan-amount': 'Loan amount',
    'interest-rate': 'Annual interest rate',
    'loan-period': 'Term (years)',
    'start-date': 'First payment date',
    'recurring-extra': 'Recurring extra'
};

const TERM_GLOSSARY = {
    principal: {
        title: 'Loan amount',
        body: 'The total money you borrow from the lender before any interest is added.',
        example: 'Example: borrowing ৳5,00,000 for a car means your starting balance is ৳5,00,000.'
    },
    apr: {
        title: 'Annual interest rate',
        body: 'The yearly percentage fee the lender charges for letting you use their money.',
        example: 'Example: 12% a year equals about 1% charged each month on what you still owe.'
    },
    term: {
        title: 'Loan term',
        body: 'How many years you have to finish paying the loan back from start to zero.',
        example: 'A longer term lowers each bill, but you pay more total interest over time.'
    },
    frequency: {
        title: 'Payments per year',
        body: 'How often you make a payment. Paying more often shrinks your balance sooner.',
        example: 'Monthly = 12 times/yr, Bi-weekly = 26 times/yr, Weekly = 52 times/yr.'
    },
    'start-date': {
        title: 'First payment date',
        body: 'The day your very first scheduled payment is due. All later dates step forward from here.',
        example: 'Used to label rows in the Payment schedule and your final payoff month.'
    },
    'recurring-extra': {
        title: 'Recurring extra payment',
        body: 'An optional bonus amount added to every payment. Every extra taka goes straight toward paying down what you owe, not interest.',
        example: 'Adding ৳2,000 extra each month can shave months or years off your loan.'
    },
    'scheduled-payment': {
        title: 'Scheduled payment',
        body: 'Your regular fixed bill for each period. Early bills go mostly to interest; later bills go mostly to the loan itself.',
        example: 'This stays the same every period unless your final payoff needs less.'
    },
    'total-interest': {
        title: 'Total interest',
        body: 'The total extra cost you pay on top of the money you actually borrowed.',
        example: 'Lower interest rate, shorter term, or extra payments all make this number smaller.'
    },
    'extra-payments': {
        title: 'Total extra payments',
        body: 'The combined sum of all bonus amounts you put toward your loan balance across the whole schedule.',
        example: 'Includes both recurring extra amounts and any one-time edits in the schedule table.'
    },
    'scheduled-count': {
        title: 'Scheduled payments',
        body: 'The original number of payments you agreed to make if you never pay anything extra.',
        example: 'Example: a 5-year monthly loan starts with 5 × 12 = 60 scheduled payments.'
    },
    'actual-count': {
        title: 'Actual payments',
        body: 'How many payments it really takes to hit 0 once your extra payments are included.',
        example: 'If scheduled is 60 and actual is 48, you finish a full year early.'
    }
};

const PRESETS = {
    personal: {
        amountByCurrency: { BDT: 500000, INR: 400000, USD: 15000, EUR: 14000, GBP: 12000 },
        annualInterestRate: 11.5,
        loanPeriodYears: 5,
        paymentsPerYear: 12
    },
    auto: {
        amountByCurrency: { BDT: 2500000, INR: 1200000, USD: 32000, EUR: 30000, GBP: 26000 },
        annualInterestRate: 9.25,
        loanPeriodYears: 6,
        paymentsPerYear: 12
    },
    home: {
        amountByCurrency: { BDT: 8000000, INR: 6000000, USD: 350000, EUR: 320000, GBP: 280000 },
        annualInterestRate: 7.25,
        loanPeriodYears: 20,
        paymentsPerYear: 12
    }
};

function getLocalTodayISO() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

class LoanCalculatorApp {
    constructor() {
        this.calculator = new LoanCalculator();
        this.scheduleManager = new ScheduleManager(this.calculator);
        this.chartsManager = new ChartsManager(this.calculator);
        this.extraPayments = [];
        this.currentParams = null;
        this.baselineSchedule = null;
        this.baselineSummary = null;
        this.modalConfirmCallback = null;
        this.recalcTimer = null;
        this.sliderRaf = null;
        this.chartMode = 'balance';
        this.showBaseline = true;
        this.metricValues = new Map();
        this.metricFrames = new Map();
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        this.defaults = {
            loanAmount: 500000,
            annualInterestRate: 11.50,
            loanPeriodYears: 5,
            paymentsPerYear: 12,
            lenderName: '',
            currency: 'BDT',
            recurringExtra: 0
        };

        this.init();
    }

    init() {
        this.activeInfoBtn = null;
        this.initLoader();
        this.bindEvents();
        this.syncThemeButton();
        this.syncPaletteButtons();
        this.loadInitialState();
        this.syncSliders();
        this.calculate({ silent: true, validateUI: false, animateNumbers: false });
    }

    initLoader() {
        const overlay = document.getElementById('loader-overlay');
        if (!overlay) return;

        const falconBtn = document.getElementById('loader-falcon');
        const falconSvg = falconBtn?.querySelector('.falcon-svg');
        const progressBar = document.getElementById('loader-progress-bar');
        const statusEl = document.getElementById('loader-status');
        const skipBtn = document.getElementById('loader-skip');

        const DURATION = 2000;
        const start = performance.now();
        let closed = false;
        let rafId = null;

        const dismiss = () => {
            if (closed) return;
            closed = true;
            cancelAnimationFrame(rafId);
            document.removeEventListener('keydown', onLoaderEsc);
            overlay.classList.add('is-leaving');
            setTimeout(() => { overlay.hidden = true; }, 280);
        };

        const onLoaderEsc = (e) => {
            if (e.key === 'Escape') dismiss();
        };

        const triggerFlap = () => {
            if (!falconBtn) return;
            falconBtn.classList.remove('is-flapping');
            void falconBtn.offsetWidth;
            falconBtn.classList.add('is-flapping');
        };

        const onMove = (e) => {
            if (!falconSvg || this.reducedMotion) return;
            const x = (e.clientX / window.innerWidth - 0.5) * 2;
            const y = (e.clientY / window.innerHeight - 0.5) * 2;
            falconSvg.style.setProperty('--fx', `${(x * 10).toFixed(1)}px`);
            falconSvg.style.setProperty('--fy', `${(y * 8).toFixed(1)}px`);
            falconSvg.style.setProperty('--fr', `${(x * 7).toFixed(1)}deg`);
        };

        overlay.addEventListener('mousemove', onMove);
        falconBtn?.addEventListener('click', triggerFlap);
        skipBtn?.addEventListener('click', dismiss);
        document.addEventListener('keydown', onLoaderEsc);

        const step = (now) => {
            if (closed) return;
            const elapsed = now - start;
            const pct = Math.min(1, elapsed / DURATION);
            if (progressBar) progressBar.style.width = `${(pct * 100).toFixed(1)}%`;
            if (statusEl) {
                if (pct >= 0.8) statusEl.textContent = 'Ready';
                else if (pct >= 0.42) statusEl.textContent = 'Setting up charts & currency scales';
            }
            if (pct < 1) rafId = requestAnimationFrame(step);
            else dismiss();
        };
        rafId = requestAnimationFrame(step);
    }

    bindEvents() {
        document.getElementById('loan-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.calculate({ validateUI: true });
        });

        document.getElementById('reset-btn').addEventListener('click', () => this.handleReset());
        document.getElementById('clear-extra-btn').addEventListener('click', () => this.handleClearExtra());
        document.getElementById('add-extra-payment').addEventListener('click', () => this.switchSection('schedule'));
        document.getElementById('theme-toggle').addEventListener('click', () => this.toggleTheme());
        document.getElementById('copy-link-btn').addEventListener('click', () => this.copyShareLink());
        document.getElementById('currency').addEventListener('change', (e) => this.handleCurrencyChange(e));

        document.querySelectorAll('.palette-swatch').forEach(btn => {
            btn.addEventListener('click', () => this.setPalette(btn.dataset.palette));
        });

        document.querySelectorAll('.preset-chip').forEach(btn => {
            btn.addEventListener('click', () => this.applyPreset(btn.dataset.preset));
        });

        document.querySelectorAll('[data-chart-mode]').forEach(btn => {
            btn.addEventListener('click', () => this.setChartMode(btn.dataset.chartMode));
        });

        document.getElementById('toggle-baseline-btn').addEventListener('click', () => this.toggleBaseline());

        this.bindSliderPair('loan-amount', 'loan-amount-range');
        this.bindSliderPair('interest-rate', 'interest-rate-range');
        this.bindSliderPair('loan-period', 'loan-period-range');

        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                this.switchSection(e.currentTarget.dataset.section);
            });
        });

        document.getElementById('schedule-filter').addEventListener('change', (e) => {
            this.scheduleManager.setFilter(e.target.value);
        });

        document.getElementById('download-csv-btn').addEventListener('click', () => {
            if (this.currentParams) this.scheduleManager.exportCSV(this.currentParams);
        });
        document.getElementById('print-btn').addEventListener('click', () => {
            if (this.currentParams) this.scheduleManager.printReport(this.currentParams);
        });
        document.getElementById('download-pdf-btn').addEventListener('click', () => {
            this.scheduleManager.exportPDF();
        });

        document.getElementById('modal-cancel').addEventListener('click', () => this.closeModal());
        document.getElementById('modal-confirm').addEventListener('click', () => this.confirmModal());
        document.addEventListener('keydown', (e) => this.handleKeydown(e));

        // Plain-language info buttons + shared popover
        document.querySelectorAll('.info-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleTermPopover(btn);
            });
        });
        document.getElementById('term-popover-close').addEventListener('click', () => this.closeTermPopover());
        document.addEventListener('click', (e) => {
            const pop = document.getElementById('term-popover');
            if (pop && !pop.hidden && !pop.contains(e.target) && !e.target.closest('.info-btn')) {
                this.closeTermPopover();
            }
        });
        window.addEventListener('resize', () => this.closeTermPopover());

        document.querySelectorAll('#loan-form input, #loan-form select').forEach(input => {
            if (input.id === 'currency' || input.classList.contains('range-slider')) return;
            input.addEventListener('blur', (e) => this.validateField(e.target));
            input.addEventListener('input', (e) => {
                this.clearFieldError(e.target);
                this.clearActivePreset();
                this.syncSliders();
                this.scheduleRecalc();
            });
            if (input.tagName === 'SELECT' || input.type === 'date') {
                input.addEventListener('change', () => this.scheduleRecalc());
            }
        });
    }

    bindSliderPair(inputId, rangeId) {
        const input = document.getElementById(inputId);
        const range = document.getElementById(rangeId);
        if (!input || !range) return;

        range.addEventListener('input', () => {
            input.value = range.value;
            this.clearFieldError(input);
            this.clearActivePreset();
            this.updateSliderVisual(range);
            if (inputId === 'interest-rate') this.updateRateReadout();

            cancelAnimationFrame(this.sliderRaf);
            this.sliderRaf = requestAnimationFrame(() => {
                this.calculate({ silent: true, validateUI: false, animateNumbers: false, instantChart: true });
            });
        });
    }

    updateSliderVisual(range) {
        const min = parseFloat(range.min) || 0;
        const max = parseFloat(range.max) || 100;
        const val = Math.min(max, Math.max(min, parseFloat(range.value) || min));
        const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
        range.style.setProperty('--pct', `${pct}%`);
    }

    updateRateReadout() {
        const readout = document.getElementById('rate-readout');
        const rate = parseFloat(document.getElementById('interest-rate').value) || 0;
        if (readout) readout.textContent = `${rate.toFixed(2)}%`;
    }

    syncSliders() {
        const pairs = [
            ['loan-amount', 'loan-amount-range'],
            ['interest-rate', 'interest-rate-range'],
            ['loan-period', 'loan-period-range']
        ];
        pairs.forEach(([inputId, rangeId]) => {
            const input = document.getElementById(inputId);
            const range = document.getElementById(rangeId);
            if (!input || !range) return;
            const num = parseFloat(input.value) || 0;
            if (inputId === 'loan-amount' && num > parseFloat(range.max)) {
                range.value = range.max;
            } else {
                range.value = Math.min(parseFloat(range.max), Math.max(parseFloat(range.min), num));
            }
            this.updateSliderVisual(range);
        });
        this.updateRateReadout();
    }

    applyPreset(name) {
        const preset = PRESETS[name];
        if (!preset) return;
        const currency = document.getElementById('currency').value || 'BDT';
        const amount = preset.amountByCurrency[currency] || preset.amountByCurrency.USD;

        document.getElementById('loan-amount').value = amount;
        document.getElementById('interest-rate').value = preset.annualInterestRate;
        document.getElementById('loan-period').value = preset.loanPeriodYears;
        document.getElementById('payments-per-year').value = preset.paymentsPerYear;

        document.querySelectorAll('.preset-chip').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.preset === name);
        });
        this.syncSliders();
        this.calculate({ silent: true, validateUI: false });
    }

    clearActivePreset() {
        document.querySelectorAll('.preset-chip').forEach(btn => btn.classList.remove('active'));
    }

    setChartMode(mode) {
        this.chartMode = mode === 'cumulative' ? 'cumulative' : 'balance';
        document.querySelectorAll('[data-chart-mode]').forEach(btn => {
            const active = btn.dataset.chartMode === this.chartMode;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
        this.syncBaselineToggle();
        this.refreshCharts();
    }

    toggleBaseline() {
        this.showBaseline = !this.showBaseline;
        this.syncBaselineToggle();
        this.refreshCharts();
    }

    syncBaselineToggle() {
        const btn = document.getElementById('toggle-baseline-btn');
        if (!btn) return;
        const hasBaseline = Boolean(this.baselineSchedule) && this.chartMode === 'balance';
        btn.hidden = !hasBaseline;
        btn.classList.toggle('active', this.showBaseline);
        btn.setAttribute('aria-pressed', String(this.showBaseline));
    }

    refreshCharts(instant = false) {
        if (!this.scheduleManager.currentSummary) return;
        this.chartsManager.updateCharts(
            this.scheduleManager.currentSchedule,
            this.scheduleManager.currentSummary,
            {
                baselineSchedule: this.baselineSchedule,
                mode: this.chartMode,
                showBaseline: this.showBaseline,
                instant
            }
        );
    }

    setPalette(palette) {
        if (!PALETTE_ICON_COLORS[palette]) return;
        if (palette === 'navy') delete document.documentElement.dataset.palette;
        else document.documentElement.dataset.palette = palette;

        try {
            localStorage.setItem(PALETTE_KEY, palette);
        } catch {
            // ignore storage errors
        }
        this.syncPaletteButtons();
        this.refreshCharts(true);
    }

    syncPaletteButtons() {
        const active = document.documentElement.dataset.palette || 'navy';
        document.querySelectorAll('.palette-swatch').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.palette === active));
        });

        const icon = document.querySelector('link[rel="icon"]');
        const colors = PALETTE_ICON_COLORS[active] || PALETTE_ICON_COLORS.navy;
        if (icon) {
            const bg = encodeURIComponent(colors[0]);
            const bar = encodeURIComponent(colors[1]);
            icon.href = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect x='2' y='2' width='28' height='28' rx='7' fill='%23fff'/%3E%3Crect x='5' y='4' width='17' height='24' rx='3' fill='none' stroke='${bg}' stroke-width='2.2'/%3E%3Cpath d='M5 11.5H22M9 8H13' stroke='${bg}' stroke-width='2' stroke-linecap='round'/%3E%3Crect x='8.5' y='15' width='4' height='4' rx='.7' fill='none' stroke='${bar}' stroke-width='1.8'/%3E%3Crect x='14.5' y='15' width='4' height='4' rx='.7' fill='none' stroke='${bg}' stroke-width='1.8'/%3E%3Crect x='8.5' y='21.5' width='4' height='4' rx='.7' fill='none' stroke='${bg}' stroke-width='1.8'/%3E%3Ccircle cx='22.5' cy='20.5' r='6.5' fill='%23fff' stroke='${bar}' stroke-width='2.2'/%3E%3Ctext x='22.5' y='24' text-anchor='middle' font-family='sans-serif' font-size='9.5' font-weight='700' fill='${bar}'%3E$%3C/text%3E%3C/svg%3E`;
        }
    }

    scheduleRecalc() {
        clearTimeout(this.recalcTimer);
        this.recalcTimer = setTimeout(() => {
            const params = this.getFormValues();
            if (this.calculator.validateParams(params).valid) {
                this.calculate({ silent: true, validateUI: false });
            }
        }, 200);
    }

    loadInitialState() {
        let saved = null;
        try {
            saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        } catch {
            saved = null;
        }

        const fromUrl = this.readUrlParams();
        const state = {
            ...this.defaults,
            startDate: getLocalTodayISO(),
            ...(saved && typeof saved === 'object' ? saved : {}),
            ...fromUrl
        };

        this.applyFormValues(state);
        if (Array.isArray(fromUrl.extraPayments)) {
            this.extraPayments = fromUrl.extraPayments;
        } else if (saved && Array.isArray(saved.extraPayments)) {
            this.extraPayments = saved.extraPayments.filter(
                ep => ep && Number(ep.paymentNumber) > 0 && Number(ep.amount) >= 0
            );
        }
    }

    readUrlParams() {
        const sp = new URLSearchParams(window.location.search);
        const out = {};
        if (sp.has('amount')) out.loanAmount = parseFloat(sp.get('amount')) || this.defaults.loanAmount;
        if (sp.has('rate')) out.annualInterestRate = parseFloat(sp.get('rate')) || 0;
        if (sp.has('years')) out.loanPeriodYears = parseInt(sp.get('years'), 10) || this.defaults.loanPeriodYears;
        if (sp.has('freq')) out.paymentsPerYear = parseInt(sp.get('freq'), 10) || this.defaults.paymentsPerYear;
        if (sp.has('start')) out.startDate = sp.get('start');
        if (sp.has('currency')) out.currency = sp.get('currency');
        if (sp.has('lender')) out.lenderName = sp.get('lender');
        if (sp.has('recurring')) out.recurringExtra = parseFloat(sp.get('recurring')) || 0;
        if (sp.has('extras')) {
            out.extraPayments = sp.get('extras')
                .split(',')
                .map(pair => {
                    const [p, a] = pair.split(':').map(Number);
                    return p > 0 && a >= 0 ? { paymentNumber: p, amount: a } : null;
                })
                .filter(Boolean);
        }
        return out;
    }

    persistState(params) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                ...params,
                extraPayments: this.extraPayments
            }));
        } catch {
            // ignore storage errors
        }

        try {
            const sp = new URLSearchParams();
            sp.set('amount', String(params.loanAmount));
            sp.set('rate', String(params.annualInterestRate));
            sp.set('years', String(params.loanPeriodYears));
            sp.set('freq', String(params.paymentsPerYear));
            sp.set('start', params.startDate);
            sp.set('currency', params.currency);
            if (params.lenderName) sp.set('lender', params.lenderName);
            if (params.recurringExtra > 0) sp.set('recurring', String(params.recurringExtra));
            if (this.extraPayments.length > 0) {
                sp.set('extras', this.extraPayments.map(ep => `${ep.paymentNumber}:${ep.amount}`).join(','));
            }
            history.replaceState(null, '', `${window.location.pathname}?${sp.toString()}${window.location.hash}`);
        } catch {
            // ignore history errors
        }
    }

    applyFormValues(state) {
        document.getElementById('loan-amount').value = state.loanAmount;
        document.getElementById('interest-rate').value = state.annualInterestRate;
        document.getElementById('loan-period').value = state.loanPeriodYears;
        document.getElementById('payments-per-year').value = state.paymentsPerYear;
        document.getElementById('start-date').value = state.startDate || getLocalTodayISO();
        document.getElementById('lender-name').value = state.lenderName || '';
        document.getElementById('currency').value = state.currency || 'BDT';
        document.getElementById('recurring-extra').value = state.recurringExtra > 0 ? state.recurringExtra : '';
        this.calculator.setCurrency(state.currency || 'BDT');
    }

    loadDefaults() {
        this.applyFormValues({ ...this.defaults, startDate: getLocalTodayISO() });
        this.clearActivePreset();
        this.syncSliders();
    }

    calculate({ silent = false, validateUI = true, animateNumbers = true, instantChart = false } = {}) {
        const params = this.getFormValues();
        if (validateUI) {
            if (!this.validateForm()) return;
        } else if (!this.calculator.validateParams(params).valid) {
            return;
        }

        this.clearErrorSummary();
        this.currentParams = params;
        this.calculator.setCurrency(params.currency);

        const { schedule, summary } = this.calculator.generateSchedule({
            ...params,
            extraPayments: this.extraPayments
        });

        if (summary.totalEarlyPayments > 0) {
            const baseline = this.calculator.generateSchedule({
                ...params,
                extraPayments: [],
                recurringExtra: 0
            });
            this.baselineSchedule = baseline.schedule;
            this.baselineSummary = baseline.summary;
        } else {
            this.baselineSchedule = null;
            this.baselineSummary = null;
        }

        this.updateSummary(summary, params, animateNumbers);
        this.updateRatioStrip(summary);
        this.syncBaselineToggle();
        this.scheduleManager.render(schedule, summary);
        this.refreshCharts(instantChart);
        this.renderExtraPaymentInputs(schedule, params.recurringExtra);
        this.persistState(params);

        if (!silent) this.showToast('Calculation updated', 'success');
    }

    getFormValues() {
        return {
            loanAmount: parseFloat(document.getElementById('loan-amount').value) || 0,
            annualInterestRate: parseFloat(document.getElementById('interest-rate').value) || 0,
            loanPeriodYears: parseInt(document.getElementById('loan-period').value, 10) || 0,
            paymentsPerYear: parseInt(document.getElementById('payments-per-year').value, 10) || 12,
            startDate: document.getElementById('start-date').value,
            lenderName: document.getElementById('lender-name').value.trim(),
            currency: document.getElementById('currency').value,
            recurringExtra: parseFloat(document.getElementById('recurring-extra').value) || 0
        };
    }

    setMetricValue(id, target, animate = true) {
        const el = document.getElementById(id);
        if (!el) return;
        const format = (v) => CURRENCY_METRIC_IDS.has(id)
            ? this.calculator.formatCurrency(v)
            : this.calculator.formatNumber(Math.round(v));

        cancelAnimationFrame(this.metricFrames.get(id));
        const prev = this.metricValues.get(id);
        this.metricValues.set(id, target);

        if (!animate || this.reducedMotion || prev === undefined || Math.abs(target - prev) < 0.01) {
            el.textContent = format(target);
            return;
        }

        const start = performance.now();
        const duration = 220;
        const tick = (now) => {
            const p = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - p, 3);
            el.textContent = format(prev + (target - prev) * eased);
            if (p < 1) this.metricFrames.set(id, requestAnimationFrame(tick));
        };
        this.metricFrames.set(id, requestAnimationFrame(tick));
    }

    updateSummary(summary, params = this.currentParams, animate = true) {
        if (!summary) return;
        this.setMetricValue('scheduled-payment', summary.scheduledPayment, animate);
        this.setMetricValue('scheduled-payments', summary.scheduledNumberOfPayments, animate);
        this.setMetricValue('actual-payments', summary.actualNumberOfPayments, animate);
        this.setMetricValue('total-early-payments', summary.totalEarlyPayments, animate);
        this.setMetricValue('total-interest', summary.totalInterest, animate);

        const savedInterestEl = document.getElementById('interest-saved-detail');
        if (savedInterestEl) {
            const saved = this.baselineSummary ? this.baselineSummary.totalInterest - summary.totalInterest : 0;
            savedInterestEl.textContent = saved > 0.01
                ? `${this.calculator.formatCurrency(saved)} saved vs scheduled`
                : 'Cost of borrowing';
        }

        const diff = summary.scheduledNumberOfPayments - summary.actualNumberOfPayments;
        const detailEl = document.getElementById('payments-saved-detail');
        if (detailEl) {
            const payoff = summary.payoffDate
                ? summary.payoffDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
                : null;
            if (payoff && diff > 0) detailEl.textContent = `Paid off ${payoff} · ${diff} fewer`;
            else if (payoff) detailEl.textContent = `Paid off ${payoff}`;
            else detailEl.textContent = diff > 0 ? `${diff} fewer vs scheduled` : 'Same as scheduled';
        }

        const metaEl = document.getElementById('summary-meta');
        if (metaEl && params) {
            const freq = FREQUENCY_LABELS[params.paymentsPerYear] || `${params.paymentsPerYear}/yr`;
            const parts = [
                `${params.annualInterestRate.toFixed(2)}% APR`,
                `${params.loanPeriodYears} yr`,
                freq
            ];
            if (params.lenderName) parts.unshift(params.lenderName);
            metaEl.textContent = parts.join(' · ');
        }
    }

    updateRatioStrip(summary) {
        const principal = summary.totalPrincipal || summary.loanAmount || 0;
        const interest = summary.totalInterest || 0;
        const total = principal + interest;
        const pPct = total > 0 ? (principal / total) * 100 : 100;
        const iPct = 100 - pPct;

        const barP = document.getElementById('ratio-bar-principal');
        const barI = document.getElementById('ratio-bar-interest');
        const lblP = document.getElementById('ratio-principal-label');
        const lblI = document.getElementById('ratio-interest-label');
        const pill = document.getElementById('savings-pill');

        if (barP) barP.style.width = `${pPct.toFixed(2)}%`;
        if (barI) barI.style.width = `${iPct.toFixed(2)}%`;
        if (lblP) lblP.textContent = `Principal ${pPct.toFixed(1)}%`;
        if (lblI) lblI.textContent = `Interest ${iPct.toFixed(1)}%`;

        if (pill) {
            const saved = this.baselineSummary ? this.baselineSummary.totalInterest - summary.totalInterest : 0;
            const fewer = summary.scheduledNumberOfPayments - summary.actualNumberOfPayments;
            if (saved > 0.01 || fewer > 0) {
                const bits = [];
                if (fewer > 0) bits.push(`${fewer} fewer`);
                if (saved > 0.01) bits.push(`${this.calculator.formatCompactCurrency(saved)} saved`);
                pill.textContent = bits.join(' · ');
                pill.hidden = false;
            } else {
                pill.hidden = true;
            }
        }
    }

    renderExtraPaymentInputs(schedule, recurringExtra = 0) {
        const container = document.getElementById('extra-payments-container');
        if (!container) return;

        const displayCount = Math.min(6, schedule.length);
        const rows = [];

        for (let i = 1; i <= displayCount; i++) {
            const row = schedule.find(r => r.paymentNumber === i);
            const amount = row ? row.extraPayment : recurringExtra;
            rows.push(`
                <div class="extra-payment-row">
                    <label class="extra-period-label" for="extra-period-${i}">Period ${i}</label>
                    <input type="number"
                           id="extra-period-${i}"
                           class="extra-payment-input${amount > 0 ? ' has-value' : ''}"
                           data-payment-number="${i}"
                           value="${amount > 0 ? amount.toFixed(2) : ''}"
                           min="0"
                           step="0.01"
                           placeholder="0.00"
                           aria-label="Extra payment for period ${i}">
                    <button type="button" class="btn btn-icon btn-remove-extra" data-payment-number="${i}" aria-label="Clear extra payment for period ${i}">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
                    </button>
                </div>
            `);
        }
        container.innerHTML = rows.join('');

        container.querySelectorAll('.extra-payment-input').forEach(input => {
            input.addEventListener('change', (e) => this.handleExtraPaymentInput(e));
        });
        container.querySelectorAll('.btn-remove-extra').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.handleExtraPaymentChange(parseInt(e.currentTarget.dataset.paymentNumber, 10), 0);
            });
        });
    }

    handleExtraPaymentInput(e) {
        const input = e.target;
        const paymentNumber = parseInt(input.dataset.paymentNumber, 10);
        const value = parseFloat(input.value) || 0;

        if (value < 0) {
            input.value = '';
            this.showToast('Extra payment cannot be negative', 'error');
            return;
        }
        this.handleExtraPaymentChange(paymentNumber, value);
    }

    updateExtraPayment(paymentNumber, amount) {
        const recurring = this.currentParams?.recurringExtra || 0;
        const index = this.extraPayments.findIndex(ep => ep.paymentNumber === paymentNumber);

        if (amount > 0 || (amount === 0 && recurring > 0)) {
            if (index >= 0) this.extraPayments[index].amount = amount;
            else this.extraPayments.push({ paymentNumber, amount });
            this.extraPayments.sort((a, b) => a.paymentNumber - b.paymentNumber);
        } else if (index >= 0) {
            this.extraPayments.splice(index, 1);
        }
    }

    handleExtraPaymentChange(paymentNumber, amount) {
        this.updateExtraPayment(paymentNumber, amount);
        this.calculate({ silent: true, validateUI: false });
    }

    handleCurrencyChange(e) {
        this.calculator.setCurrency(e.target.value);
        if (this.currentParams && this.scheduleManager.currentSummary) {
            this.currentParams.currency = e.target.value;
            this.updateSummary(this.scheduleManager.currentSummary, this.currentParams, false);
            this.updateRatioStrip(this.scheduleManager.currentSummary);
            this.scheduleManager.applyFilter();
            this.refreshCharts(true);
            this.persistState(this.currentParams);
        }
    }

    async copyShareLink() {
        try {
            await navigator.clipboard.writeText(window.location.href);
            this.showToast('Scenario link copied', 'success');
        } catch {
            this.showToast('Copy the URL from the address bar', 'info');
        }
    }

    toggleTheme() {
        const isDark = document.documentElement.dataset.theme === 'dark';
        if (isDark) delete document.documentElement.dataset.theme;
        else document.documentElement.dataset.theme = 'dark';

        try {
            localStorage.setItem(THEME_KEY, isDark ? 'light' : 'dark');
        } catch {
            // ignore storage errors
        }
        this.syncThemeButton();
        this.refreshCharts(true);
    }

    syncThemeButton() {
        const btn = document.getElementById('theme-toggle');
        if (!btn) return;
        const isDark = document.documentElement.dataset.theme === 'dark';
        btn.setAttribute('aria-pressed', String(isDark));
        btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
        btn.setAttribute('title', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    }

    switchSection(sectionId) {
        this.closeTermPopover();
        const target = document.getElementById(sectionId);
        if (!target) return;

        document.querySelectorAll('.nav-link').forEach(l => {
            l.classList.toggle('active', l.dataset.section === sectionId);
        });
        document.querySelectorAll('.section').forEach(s => {
            s.classList.toggle('active', s.id === sectionId);
        });
    }

    handleReset() {
        this.showModal('Reset calculator', 'Reset all loan inputs to defaults and clear extra payments?', () => {
            this.loadDefaults();
            this.extraPayments = [];
            this.scheduleManager.clearExtraPayments();
            this.clearErrorSummary();
            this.calculate({ silent: true, validateUI: false });
            this.showToast('Reset to defaults', 'success');
        });
    }

    handleClearExtra() {
        this.extraPayments = [];
        document.getElementById('recurring-extra').value = '';
        this.scheduleManager.clearExtraPayments();
        this.calculate({ silent: true, validateUI: false });
        this.showToast('Extra payments cleared', 'success');
    }

    showModal(title, message, onConfirm) {
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-message').textContent = message;
        this.modalConfirmCallback = onConfirm;
        document.getElementById('confirm-modal').showModal();
    }

    closeModal() {
        document.getElementById('confirm-modal').close();
        this.modalConfirmCallback = null;
    }

    confirmModal() {
        if (this.modalConfirmCallback) this.modalConfirmCallback();
        this.closeModal();
    }

    handleKeydown(e) {
        if (e.key === 'Enter' && e.target.closest('#loan-form') && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) {
            if (!e.shiftKey) {
                e.preventDefault();
                if (e.target.classList.contains('extra-payment-input')) {
                    this.handleExtraPaymentInput(e);
                } else {
                    this.calculate({ validateUI: true });
                }
            }
        }
        if (e.key === 'Escape') {
            const pop = document.getElementById('term-popover');
            if (pop && !pop.hidden) {
                this.closeTermPopover();
                return;
            }
            const modal = document.getElementById('confirm-modal');
            if (modal.open) this.closeModal();
        }
    }

    toggleTermPopover(btn) {
        const pop = document.getElementById('term-popover');
        const entry = TERM_GLOSSARY[btn.dataset.term];
        if (!pop || !entry) return;

        if (this.activeInfoBtn === btn && !pop.hidden) {
            this.closeTermPopover();
            return;
        }

        this.closeTermPopover();
        document.getElementById('term-popover-title').textContent = entry.title;
        document.getElementById('term-popover-body').textContent = entry.body;
        document.getElementById('term-popover-example').textContent = entry.example;

        pop.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        this.activeInfoBtn = btn;

        const bRect = btn.getBoundingClientRect();
        const pRect = pop.getBoundingClientRect();
        const margin = 12;
        let top = bRect.bottom + 8;
        if (top + pRect.height > window.innerHeight - margin) {
            top = Math.max(margin, bRect.top - pRect.height - 8);
        }
        let left = bRect.left - pRect.width / 2 + bRect.width / 2;
        left = Math.min(Math.max(margin, left), window.innerWidth - pRect.width - margin);

        pop.style.top = `${Math.round(top)}px`;
        pop.style.left = `${Math.round(left)}px`;
    }

    closeTermPopover() {
        const pop = document.getElementById('term-popover');
        if (pop) pop.hidden = true;
        if (this.activeInfoBtn) {
            this.activeInfoBtn.setAttribute('aria-expanded', 'false');
            this.activeInfoBtn = null;
        }
    }

    validateForm() {
        const fieldIds = Object.keys(FIELD_LABELS);
        const errors = [];
        for (const id of fieldIds) {
            const field = document.getElementById(id);
            if (!field) continue;
            const message = this.getFieldError(field);
            this.applyFieldError(field, message);
            if (message) errors.push({ id, label: FIELD_LABELS[id], message });
        }

        const summary = document.getElementById('form-error-summary');
        const list = document.getElementById('error-summary-list');
        if (errors.length > 0 && summary && list) {
            list.innerHTML = errors
                .map(err => `<li><a href="#${err.id}">${err.label}: ${err.message}</a></li>`)
                .join('');
            summary.hidden = false;
            summary.focus();
            return false;
        }
        this.clearErrorSummary();
        return true;
    }

    clearErrorSummary() {
        const summary = document.getElementById('form-error-summary');
        const list = document.getElementById('error-summary-list');
        if (summary) summary.hidden = true;
        if (list) list.innerHTML = '';
    }

    getFieldError(field) {
        const value = field.value.trim();
        if (field.id === 'loan-amount' && (!value || parseFloat(value) <= 0)) {
            return 'must be greater than zero';
        }
        if (field.id === 'interest-rate') {
            const rate = parseFloat(value);
            if (value === '' || rate < 0 || rate > 100) return 'must be between 0% and 100%';
        }
        if (field.id === 'loan-period') {
            const period = parseInt(value, 10);
            if (!value || period < 1 || period > 50) return 'must be between 1 and 50 years';
        }
        if (field.id === 'start-date' && !value) {
            return 'is required';
        }
        if (field.id === 'recurring-extra' && value !== '' && parseFloat(value) < 0) {
            return 'cannot be negative';
        }
        return '';
    }

    validateField(field) {
        const message = this.getFieldError(field);
        this.applyFieldError(field, message);
        return !message;
    }

    applyFieldError(field, message) {
        const container = field.closest('.form-group') || field.parentNode;
        const errorId = `${field.id}-error`;
        const existing = document.getElementById(errorId);
        if (existing) existing.remove();

        const descTokens = (field.getAttribute('aria-describedby') || '')
            .split(/\s+/)
            .filter(id => id && id !== errorId);

        if (message) {
            field.classList.add('error');
            field.setAttribute('aria-invalid', 'true');
            const errorEl = document.createElement('span');
            errorEl.id = errorId;
            errorEl.className = 'field-error';
            errorEl.textContent = `${FIELD_LABELS[field.id] || 'Field'} ${message}`;
            container.appendChild(errorEl);
            descTokens.push(errorId);
        } else {
            field.classList.remove('error');
            field.removeAttribute('aria-invalid');
        }

        if (descTokens.length > 0) field.setAttribute('aria-describedby', descTokens.join(' '));
        else field.removeAttribute('aria-describedby');
    }

    clearFieldError(field) {
        this.applyFieldError(field, '');
    }

    showToast(message, type = 'info') {
        this.scheduleManager.showToast(message, type);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.app = new LoanCalculatorApp();
});

export { LoanCalculatorApp };
