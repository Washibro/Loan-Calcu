/**
 * Loan Calculator - Charts Module
 * Uses Chart.js for loan balance and payment breakdown visualizations
 */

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

        ctx.font = '500 20px "JetBrains Mono", monospace';
        ctx.fillStyle = '#171717';
        ctx.fillText(meta.value, x, y - 6);

        ctx.font = '400 11px Inter, sans-serif';
        ctx.fillStyle = '#737373';
        ctx.fillText(meta.label, x, y + 14);
        ctx.restore();
    }
};

export class ChartsManager {
    constructor(calculator) {
        this.calculator = calculator;
        this.breakdownChart = null;
        this.balanceChart = null;
        this.colors = {
            accent: '#047857',
            accentFill: 'rgba(4, 120, 87, 0.08)',
            interest: '#b91c1c',
            grid: 'rgba(23, 23, 23, 0.06)',
            tick: '#737373',
            tooltipBg: '#171717'
        };
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    updateCharts(schedule, summary) {
        this.renderBalanceChart(schedule);
        this.renderBreakdownChart(summary);
    }

    renderBreakdownChart(summary) {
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

        if (!Chart.registry.getPlugin('centerText')) {
            Chart.register(CENTER_TEXT_PLUGIN);
        }

        const data = {
            labels: ['Principal', 'Interest'],
            datasets: [{
                data: [totalPrincipal, totalInterest],
                backgroundColor: [this.colors.accent, this.colors.interest],
                borderColor: '#ffffff',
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
                    backgroundColor: this.colors.tooltipBg,
                    titleColor: '#fafafa',
                    bodyColor: '#fafafa',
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
                duration: this.reducedMotion ? 0 : 220,
                easing: 'easeOutQuart'
            }
        };

        if (this.breakdownChart) {
            this.breakdownChart.data = data;
            this.breakdownChart.$centerText = { value: `${principalPct}%`, label: 'principal' };
            this.breakdownChart.update();
        } else {
            this.breakdownChart = new Chart(ctx, { type: 'doughnut', data, options });
            this.breakdownChart.$centerText = { value: `${principalPct}%`, label: 'principal' };
            this.breakdownChart.draw();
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

    renderBalanceChart(schedule) {
        const ctx = document.getElementById('balance-chart');
        if (!ctx) return;

        if (!schedule.length) {
            this.clearChart('balance-chart');
            return;
        }

        const maxPoints = 60;
        const step = Math.max(1, Math.ceil(schedule.length / maxPoints));
        const sampled = [];

        for (let i = 0; i < schedule.length; i += step) {
            const row = schedule[i];
            sampled.push({
                x: row.paymentNumber,
                y: row.endingBalance,
                date: this.calculator.formatDate(row.paymentDate)
            });
        }

        const lastRow = schedule[schedule.length - 1];
        if (lastRow && sampled[sampled.length - 1].x !== lastRow.paymentNumber) {
            sampled.push({
                x: lastRow.paymentNumber,
                y: lastRow.endingBalance,
                date: this.calculator.formatDate(lastRow.paymentDate)
            });
        }

        const data = {
            datasets: [{
                label: 'Remaining balance',
                data: sampled.map(d => ({ x: d.x, y: d.y })),
                borderColor: this.colors.accent,
                backgroundColor: this.colors.accentFill,
                borderWidth: 2,
                fill: true,
                tension: 0.2,
                pointRadius: 0,
                pointHoverRadius: 4,
                pointBackgroundColor: this.colors.accent,
                pointBorderColor: '#ffffff',
                pointBorderWidth: 2
            }]
        };

        const options = {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: this.colors.tooltipBg,
                    titleColor: '#fafafa',
                    bodyColor: '#fafafa',
                    padding: 10,
                    cornerRadius: 8,
                    displayColors: false,
                    callbacks: {
                        title: (items) => {
                            const item = items[0];
                            const point = sampled.find(d => d.x === item.parsed.x);
                            return point ? `Period ${point.x} (${point.date})` : '';
                        },
                        label: (context) => `Balance: ${this.calculator.formatCurrency(context.parsed.y)}`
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
                        color: this.colors.tick,
                        font: { size: 11, family: '"JetBrains Mono", monospace' },
                        maxTicksLimit: 8
                    }
                },
                y: {
                    beginAtZero: true,
                    border: { display: false },
                    grid: { color: this.colors.grid },
                    ticks: {
                        color: this.colors.tick,
                        font: { size: 11, family: '"JetBrains Mono", monospace' },
                        maxTicksLimit: 6,
                        callback: (value) => this.calculator.formatCurrency(value)
                    }
                }
            },
            animation: {
                duration: this.reducedMotion ? 0 : 250,
                easing: 'easeOutQuart'
            }
        };

        if (this.balanceChart) {
            this.balanceChart.data = data;
            this.balanceChart.options.scales.y.ticks.callback = (value) => this.calculator.formatCurrency(value);
            this.balanceChart.update();
        } else {
            this.balanceChart = new Chart(ctx, { type: 'line', data, options });
        }
    }

    clearChart(canvasId) {
        const ctx = document.getElementById(canvasId);
        if (!ctx) return;

        const isBreakdown = canvasId === 'breakdown-chart';
        const chart = isBreakdown ? this.breakdownChart : this.balanceChart;
        if (chart) {
            chart.destroy();
            if (isBreakdown) {
                this.breakdownChart = null;
            } else {
                this.balanceChart = null;
            }
        }
        ctx.getContext('2d').clearRect(0, 0, ctx.width, ctx.height);
    }

    destroy() {
        this.clearChart('breakdown-chart');
        this.clearChart('balance-chart');
    }
}
