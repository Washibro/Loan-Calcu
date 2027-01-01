/**
 * Loan Calculator - Main Application Controller
 * Coordinates form state, schedule rendering, and charts
 */

import { LoanCalculator } from './calculator.js';
import { ScheduleManager } from './schedule.js';
import { ChartsManager } from './charts.js';

window.app = null;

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

class LoanCalculatorApp {
    constructor() {
        this.calculator = new LoanCalculator();
        this.scheduleManager = new ScheduleManager(this.calculator);
        this.chartsManager = new ChartsManager(this.calculator);
        this.extraPayments = [];
        this.currentParams = null;
        this.modalConfirmCallback = null;

        this.defaults = {
            loanAmount: 500000,
            annualInterestRate: 11.50,
            loanPeriodYears: 5,
            paymentsPerYear: 60,
            lenderName: '',
            currency: 'BDT'
        };

        this.init();
    }

    init() {
        this.bindEvents();
        this.loadDefaults();
        this.setDefaultDate();
        this.calculate({ silent: true });
    }

    bindEvents() {
        document.getElementById('loan-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.calculate();
        });

        document.getElementById('reset-btn').addEventListener('click', () => this.handleReset());
        document.getElementById('clear-extra-btn').addEventListener('click', () => this.handleClearExtra());
        document.getElementById('add-extra-payment').addEventListener('click', () => this.switchSection('schedule'));
        document.getElementById('currency').addEventListener('change', (e) => this.handleCurrencyChange(e));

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

        document.querySelectorAll('#loan-form input, #loan-form select').forEach(input => {
            input.addEventListener('blur', (e) => this.validateField(e.target));
            input.addEventListener('input', (e) => this.clearFieldError(e.target));
        });
    }

    loadDefaults() {
        document.getElementById('loan-amount').value = this.defaults.loanAmount;
        document.getElementById('interest-rate').value = this.defaults.annualInterestRate;
        document.getElementById('loan-period').value = this.defaults.loanPeriodYears;
        document.getElementById('payments-per-year').value = this.defaults.paymentsPerYear;
        document.getElementById('lender-name').value = this.defaults.lenderName;
        document.getElementById('currency').value = this.defaults.currency;
        this.calculator.setCurrency(this.defaults.currency);
    }

    setDefaultDate() {
        const dateInput = document.getElementById('start-date');
        if (!dateInput.value) {
            dateInput.value = new Date().toISOString().split('T')[0];
        }
    }

    calculate({ silent = false } = {}) {
        const params = this.getFormValues();
        const validation = this.calculator.validateParams(params);
        if (!validation.valid) {
            this.showToast(validation.errors.join(', '), 'error');
            return;
        }

        this.currentParams = params;
        this.calculator.setCurrency(params.currency);

        const { schedule, summary } = this.calculator.generateSchedule({
            ...params,
            extraPayments: this.extraPayments
        });

        this.updateSummary(summary, params);
        this.scheduleManager.render(schedule, summary);
        this.chartsManager.updateCharts(schedule, summary);
        this.renderExtraPaymentInputs(schedule);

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
            currency: document.getElementById('currency').value
        };
    }

    updateSummary(summary, params = this.currentParams) {
        if (!summary) return;
        const values = {
            'scheduled-payment': summary.scheduledPayment,
            'scheduled-payments': summary.scheduledNumberOfPayments,
            'actual-payments': summary.actualNumberOfPayments,
            'total-early-payments': summary.totalEarlyPayments,
            'total-interest': summary.totalInterest
        };

        Object.entries(values).forEach(([id, value]) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.textContent = CURRENCY_METRIC_IDS.has(id)
                ? this.calculator.formatCurrency(value)
                : this.calculator.formatNumber(value);
        });

        const diff = summary.scheduledNumberOfPayments - summary.actualNumberOfPayments;
        const detailEl = document.getElementById('payments-saved-detail');
        if (detailEl) {
            detailEl.textContent = diff > 0
                ? `${diff} fewer vs scheduled`
                : 'Same as scheduled';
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

    renderExtraPaymentInputs(schedule) {
        const container = document.getElementById('extra-payments-container');
        if (!container) return;

        const displayCount = Math.min(6, schedule.length);
        const existingExtras = new Map(this.extraPayments.map(ep => [ep.paymentNumber, ep.amount]));
        const rows = [];

        for (let i = 1; i <= displayCount; i++) {
            const amount = existingExtras.get(i) || 0;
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
        const index = this.extraPayments.findIndex(ep => ep.paymentNumber === paymentNumber);
        if (amount > 0) {
            if (index >= 0) this.extraPayments[index].amount = amount;
            else this.extraPayments.push({ paymentNumber, amount });
            this.extraPayments.sort((a, b) => a.paymentNumber - b.paymentNumber);
        } else if (index >= 0) {
            this.extraPayments.splice(index, 1);
        }
    }

    handleExtraPaymentChange(paymentNumber, amount) {
        this.updateExtraPayment(paymentNumber, amount);
        this.calculate({ silent: true });
    }

    handleCurrencyChange(e) {
        this.calculator.setCurrency(e.target.value);
        if (this.currentParams && this.scheduleManager.currentSummary) {
            this.currentParams.currency = e.target.value;
            this.updateSummary(this.scheduleManager.currentSummary, this.currentParams);
            this.scheduleManager.applyFilter();
            this.chartsManager.updateCharts(
                this.scheduleManager.currentSchedule,
                this.scheduleManager.currentSummary
            );
        }
    }

    switchSection(sectionId) {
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
            this.setDefaultDate();
            this.extraPayments = [];
            this.scheduleManager.clearExtraPayments();
            this.calculate({ silent: true });
            this.showToast('Reset to defaults', 'success');
        });
    }

    handleClearExtra() {
        this.extraPayments = [];
        this.scheduleManager.clearExtraPayments();
        this.calculate({ silent: true });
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
                    this.calculate();
                }
            }
        }
        if (e.key === 'Escape') {
            const modal = document.getElementById('confirm-modal');
            if (modal.open) this.closeModal();
        }
    }

    validateField(field) {
        const value = field.value.trim();
        let message = '';

        if (field.id === 'loan-amount' && (!value || parseFloat(value) <= 0)) {
            message = 'Loan amount must be greater than zero';
        } else if (field.id === 'interest-rate') {
            const rate = parseFloat(value);
            if (value === '' || rate < 0 || rate > 100) {
                message = 'Interest rate must be between 0% and 100%';
            }
        } else if (field.id === 'loan-period') {
            const period = parseInt(value, 10);
            if (!value || period < 1 || period > 50) {
                message = 'Term must be between 1 and 50 years';
            }
        } else if (field.id === 'start-date' && !value) {
            message = 'Start date is required';
        }

        const container = field.closest('.form-group') || field.parentNode;
        const existing = container.querySelector('.field-error');
        if (existing) existing.remove();

        field.classList.toggle('error', Boolean(message));
        if (message) {
            const errorEl = document.createElement('span');
            errorEl.className = 'field-error';
            errorEl.textContent = message;
            container.appendChild(errorEl);
        }
        return !message;
    }

    clearFieldError(field) {
        field.classList.remove('error');
        const container = field.closest('.form-group') || field.parentNode;
        const existing = container.querySelector('.field-error');
        if (existing) existing.remove();
    }

    showToast(message, type = 'info') {
        this.scheduleManager.showToast(message, type);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.app = new LoanCalculatorApp();
});

export { LoanCalculatorApp };
