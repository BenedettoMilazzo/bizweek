import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Chart, registerables } from 'chart.js';

/** Grafico Chart.js (solo nel browser). */
@Component({
  selector: 'ins-chart', standalone: true,
  template: `<div [style.height.px]="height"><canvas #c></canvas></div>`,
})
export class ChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() type: any = 'line'; @Input() labels: string[] = []; @Input() datasets: any[] = []; @Input() height = 280; @Input() options: any = {};
  @ViewChild('c') canvas!: ElementRef<HTMLCanvasElement>;
  private chart?: Chart; private browser: boolean;
  constructor(@Inject(PLATFORM_ID) pid: object) { this.browser = isPlatformBrowser(pid); if (this.browser) { Chart.register(...registerables); } }
  ngAfterViewInit() { this.draw(); }
  ngOnChanges() { this.draw(); }
  ngOnDestroy() { this.chart?.destroy(); }
  private draw() {
    if (!this.browser || !this.canvas) { return; }
    this.chart?.destroy();
    this.chart = new Chart(this.canvas.nativeElement, {
      type: this.type, data: { labels: this.labels, datasets: this.datasets },
      options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { family: 'Inter' } } } },
        scales: this.type === 'doughnut' ? {} : { y: { beginAtZero: true, grid: { color: '#ECEAE3' } }, x: { grid: { display: false } } }, ...this.options },
    });
  }
}

export const COLORS = ['#2D46E6', '#FF6A3D', '#12B886', '#FFC93C', '#0E1A33', '#8B5CF6'];
