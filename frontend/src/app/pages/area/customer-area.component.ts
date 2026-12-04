import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { COMMON } from '../../shared/shared';
import {
  CustomerCouponsComponent,
  CustomerDashboardComponent,
  CustomerFollowsComponent,
  CustomerInsightsComponent,
  CustomerMessagesComponent,
  CustomerOrdersComponent,
} from './customer-pages.component';

type Section = 'dashboard' | 'followed' | 'orders' | 'messages' | 'coupons' | 'updates' | 'stats' | 'analytics';

/**
 * Shell area cliente: monta i componenti reali di customer-pages
 * (prima era uno stub con soli empty-state).
 */
@Component({
  selector: 'ins-customer-area',
  standalone: true,
  imports: [
    ...COMMON,
    CustomerDashboardComponent,
    CustomerFollowsComponent,
    CustomerOrdersComponent,
    CustomerMessagesComponent,
    CustomerCouponsComponent,
    CustomerInsightsComponent,
  ],
  template: `
    <ins-customer-dashboard *ngIf="section === 'dashboard'"></ins-customer-dashboard>
    <ins-customer-follows *ngIf="section === 'followed'"></ins-customer-follows>
    <ins-customer-orders *ngIf="section === 'orders'"></ins-customer-orders>
    <ins-customer-messages *ngIf="section === 'messages'"></ins-customer-messages>
    <ins-customer-coupons *ngIf="section === 'coupons'" [mode]="'coupons'"></ins-customer-coupons>
    <ins-customer-coupons *ngIf="section === 'updates'" [mode]="'updates'"></ins-customer-coupons>
    <ins-customer-insights *ngIf="section === 'stats'" [mode]="'stats'"></ins-customer-insights>
    <ins-customer-insights *ngIf="section === 'analytics'" [mode]="'analytics'"></ins-customer-insights>
  `,
})
export class CustomerAreaComponent implements OnInit {
  section: Section = 'dashboard';

  constructor(private route: ActivatedRoute) {}

  ngOnInit() {
    this.section = (this.route.snapshot.data['section'] || 'dashboard') as Section;
  }
}
