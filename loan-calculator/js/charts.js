/**
 * Loan Calculator - Charts Module
 * Balance curve (with optional baseline) or cumulative principal vs interest, plus breakdown ring
 */

let centerTextRegistered = false;

const CENTER_TEXT_PLUGIN = {
    id: 'centerText',
    afterDraw(chart) {
        const meta = chart.$centerText;
        if (!meta || !chart.chartArea) return;
        const { left, right, top, bottom } = chart.chartArea;
        const x = (left + right) / 2;
        const y = (top + bottom) / 2;
        const ctx = chart.ctx;

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.font = '500 24px "Newsreader", Georgia, serif';
        ctx.fillStyle = meta.valueColor;
        ctx.fillText(meta.value, x, y - 6);

        ctx.font = '400 12px "Source Sans 3", sans-serif';
        ctx.fillStyle = meta.labelColor;
        ctx.fillText(meta.label, x, y + 14);
        ctx.restore();
    }
};

export class ChartsManager {
    constructor(calculator) {
        this.calculator = calculator;
        this.breakdownChart = null;
        this.balanceChart = null;
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    getThemeColors() {
        const cs = getComputedStyle(document.documentElement);
        const read = (name, fallback) => cs.getPropertyValue(name).trim() || fallback;
        return {
            accent: read('--accent-line', '#1e3a8a'),
            accentFill: read('--accent-fill', 'rgba(30, 58, 138, 0.1)'),
            interest: read('--interest', '#92400e'),
            grid: read('--chart-grid', 'rgba(15, 23, 42, 0.08)'),
            tick: read('--chart-tick', '#526071'),
            tooltipBg: read('--chart-tooltip-bg', '#0f172a'),
            tooltipFg: read('--chart-tooltip-fg', '#f8fafc'),
            textPrimary: read('--text-primary', '#0f172a'),
            textMuted: read('--text-muted', '#526071'),
            border: read('--bg', '#f4f6fa')
        };
    }

    updateCharts(schedule, summary, { baselineSchedule = null, mode = 'balance', showBaseline = true, instant = false } = {}) {
        const colors = this.getThemeColors();
        this.renderMainChart(schedule, summary, { baselineSchedule, mode, showBaseline, instant, colors });
        this.renderBreakdownChart(summary, { instant, colors });
    }

    renderBreakdownChart(summary, { instant = false, colors = this.getThemeColors() } = {}) {
        const ctx = document.getElementById('breakdown-chart');
        if (!ctx) return;

        const totalPrincipal = summary.totalPrincipal || summary.loanAmount || 0;
        const totalInterest = summary.totalInterest || 0;
        const totalPaid = totalPrincipal + totalInterest;

        if (totalPaid === 0) {
            this.clearChart('breakdown-chart');
            this.updateLegend(0, 0, 0, 0, 0);
            return;
        }

        const principalPct = ((totalPrincipal / totalPaid) * 100).toFixed(1);
        const interestPct = ((totalInterest / totalPaid) * 100).toFixed(1);
        this.updateLegend(totalPrincipal, totalInterest, totalPaid, principalPct, interestPct);

        if (!centerTextRegistered) {
            Chart.register(CENTER_TEXT_PLUGIN);
            centerTextRegistered = true;
        }

        const data = {
            labels: ['Principal', 'Interest'],
            datasets: [{
                data: [totalPrincipal, totalInterest],
                backgroundColor: [colors.accent, colors.interest],
                borderColor: colors.border,
                borderWidth: 2,
                hoverOffset: 4
            }]
        };

        const options = {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: colors.tooltipBg,
                    titleColor: colors.tooltipFg,
                    bodyColor: colors.tooltipFg,
                    padding: 10,
                    cornerRadius: 8,
                    displayColors: true,
                    callbacks: {
                        label: (context) => {
                            const pct = ((context.raw / totalPaid) * 100).toFixed(1);
                            return `${context.label}: ${this.calculator.formatCurrency(context.raw)} (${pct}%)`;
                        }
                    }
                }
            },
            animation: {
                duration: this.reducedMotion || instant ? 0 : 220,
                easing: 'easeOutQuart'
            }
        };

        const centerText = {
            value: `${principalPct}%`,
            label: 'principal',
            valueColor: colors.textPrimary,
            labelColor: colors.textMuted
        };

        if (this.breakdownChart) {
            this.breakdownChart.data = data;
            this.breakdownChart.options = options;
            this.breakdownChart.$centerText = centerText;
            this.breakdownChart.update(this.reducedMotion || instant ? 'none' : undefined);
        } else {
            this.breakdownChart = new Chart(ctx, { type: 'doughnut', data, options });
            this.breakdownChart.$centerText = centerText;
            this.breakdownChart.update('none');
        }
    }

    updateLegend(principal, interest, total, principalPct, interestPct) {
        const setText = (id, text) => {
            const el = document.getElementById(id);
            if (el) el.textContent = text;
        };
        if (total === 0) {
            setText('legend-principal', '—');
            setText('legend-interest', '—');
            setText('legend-total', '—');
            return;
        }
        setText('legend-principal', `${this.calculator.formatCurrency(principal)} (${principalPct}%)`);
        setText('legend-interest', `${this.calculator.formatCurrency(interest)} (${interestPct}%)`);
        setText('legend-total', this.calculator.formatCurrency(total));
    }

    sampleSchedule(schedule, maxPoints = 60) {
        const step = Math.max(1, Math.ceil(schedule.length / maxPoints));
        let cumPrincipal = 0;
        let cumInterest = 0;
        const sampled = [];

        for (let i = 0; i < schedule.length; i++) {
            const row = schedule[i];
            cumPrincipal += row.principal;
            cumInterest += row.interest;
            if (i % step === 0 || i === schedule.length - 1) {
                sampled.push({
                    x: row.paymentNumber,
                    balance: row.endingBalance,
                    cumPrincipal,
                    cumInterest,
                    date: this.calculator.formatDate(row.paymentDate)
                });
            }
        }
        return sampled;
    }

    renderMainChart(schedule, summary, { baselineSchedule, mode, showBaseline, instant, colors }) {
        const ctx = document.getElementById('balance-chart');
        if (!ctx) return;

        if (!schedule.length) {
            this.clearChart('balance-chart');
            return;
        }

        const sampled = this.sampleSchedule(schedule);
        const titleEl = document.getElementById('main-chart-title');
        const metaEl = document.getElementById('balance-chart-meta');
        let datasets = [];
        let baselineSampled = [];
        let showLegendColors = false;

        if (mode === 'cumulative') {
            showLegendColors = true;
            if (titleEl) titleEl.textContent = 'Cumulative paid';
            if (metaEl) metaEl.textContent = 'Total principal vs interest paid over time';
            datasets = [
                {
                    label: 'Cumulative principal',
                    data: sampled.map(d => ({ x: d.x, y: d.cumPrincipal })),
                    borderColor: colors.accent,
                    backgroundColor: colors.accentFill,
                    borderWidth: 2,
                    fill: true,
                    tension: 0.2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    pointBackgroundColor: colors.accent,
                    pointBorderColor: colors.border,
                    pointBorderWidth: 2
                },
                {
                    label: 'Cumulative interest',
                    data: sampled.map(d => ({ x: d.x, y: d.cumInterest })),
                    borderColor: colors.interest,
                    borderWidth: 2,
                    fill: false,
                    tension: 0.2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    pointBackgroundColor: colors.interest,
                    pointBorderColor: colors.border,
                    pointBorderWidth: 2
                }
            ];
        } else {
            const hasBaseline = showBaseline && Array.isArray(baselineSchedule) && baselineSchedule.length > 0;
            showLegendColors = hasBaseline;
            if (titleEl) titleEl.textContent = 'Balance over time';
            if (metaEl) {
                metaEl.textContent = hasBaseline
                    ? `${summary.actualNumberOfPayments} vs ${summary.scheduledNumberOfPayments} periods · dashed line shows original balance`
                    : 'Remaining principal by payment period';
            }
            datasets = [{
                label: hasBaseline ? 'With extra payments' : 'Remaining balance',
                data: sampled.map(d => ({ x: d.x, y: d.balance })),
                borderColor: colors.accent,
                backgroundColor: colors.accentFill,
                borderWidth: 2,
                fill: true,
                tension: 0.2,
                pointRadius: 0,
                pointHoverRadius: 4,
                pointBackgroundColor: colors.accent,
                pointBorderColor: colors.border,
                pointBorderWidth: 2
            }];
            if (hasBaseline) {
                baselineSampled = this.sampleSchedule(baselineSchedule);
                datasets.push({
                    label: 'Original schedule',
                    data: baselineSampled.map(d => ({ x: d.x, y: d.balance })),
                    borderColor: colors.tick,
                    borderDash: [5, 5],
                    borderWidth: 1.5,
                    fill: false,
                    tension: 0.2,
                    pointRadius: 0,
                    pointHoverRadius: 3,
                    pointBackgroundColor: colors.tick
                });
            }
        }

        const options = {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'nearest', axis: 'x', intersect: false },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: colors.tooltipBg,
                    titleColor: colors.tooltipFg,
                    bodyColor: colors.tooltipFg,
                    padding: 10,
                    cornerRadius: 8,
                    displayColors: showLegendColors,
                    callbacks: {
                        title: (items) => {
                            const x = items[0]?.parsed.x;
                            const pt = sampled.find(d => d.x === x) || baselineSampled.find(d => d.x === x);
                            return pt ? `Period ${pt.x} (${pt.date})` : `Period ${x}`;
                        },
                        label: (context) => `${context.dataset.label}: ${this.calculator.formatCurrency(context.parsed.y)}`
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    position: 'bottom',
                    border: { display: false },
                    grid: { display: false },
                    ticks: {
                        color: colors.tick,
                        font: { size: 12, family: '"Source Sans 3", sans-serif' },
                        maxTicksLimit: 8
                    }
                },
                y: {
                    beginAtZero: true,
                    border: { display: false },
                    grid: { color: colors.grid },
                    ticks: {
                        color: colors.tick,
                        font: { size: 12, family: '"Source Sans 3", sans-serif' },
                        maxTicksLimit: 6,
                        callback: (value) => this.calculator.formatCompactCurrency(value)
                    }
                }
            },
            animation: {
                duration: this.reducedMotion || instant ? 0 : 240,
                easing: 'easeOutQuart'
            }
        };

        if (this.balanceChart) {
            this.balanceChart.data = { datasets };
            this.balanceChart.options = options;
            this.balanceChart.update(this.reducedMotion || instant ? 'none' : undefined);
        } else {
            this.balanceChart = new Chart(ctx, { type: 'line', data: { datasets }, options });
        }
    }

    clearChart(canvasId) {
        const ctx = document.getElementById(canvasId);
        if (!ctx) return;
        const isBreakdown = canvasId === 'breakdown-chart';
        const chart = isBreakdown ? this.breakdownChart : this.balanceChart;
        if (chart) {
            chart.destroy();
            if (isBreakdown) this.breakdownChart = null;
            else this.balanceChart = null;
        }
        ctx.getContext('2d').clearRect(0, 0, ctx.width, ctx.height);
    }

    destroy() {
        this.clearChart('breakdown-chart');
        this.clearChart('balance-chart');
    }
}
