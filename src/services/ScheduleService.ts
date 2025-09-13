import { UserStore } from '../storage/UserStore';
import { I18nService } from './i18nService';
import { DigikalaClient } from './DigikalaClient';
import TelegramBot from 'node-telegram-bot-api';
import { UserSession } from '../types/User';
import { UserFilter } from '../types/Filter';

export class ScheduleService {
  private intervalHandle?: NodeJS.Timeout;

  constructor(
    private bot: TelegramBot,
    private userStore: UserStore,
    private i18n: I18nService,
    private digikala: DigikalaClient
  ) {}

  start(intervalMs = 3600000) {
    this.intervalHandle = setInterval(() => this.runOnceForAll(), intervalMs);
  }

  stop() {
    if (this.intervalHandle) clearInterval(this.intervalHandle);
  }

  async runOnceForAll() {
    const allUsers = this.userStore.all();
    for (const user of Object.values(allUsers)) {
      for (const filter of user.filters.filter(f => f.active)) {
        await this.evaluateFilter(user, filter);
      }
    }
  }

  private async evaluateFilter(user: UserSession, filter: UserFilter) {
    const t = (key: string, vars?: any) => this.i18n.t(user.language, key as any, vars);

    try {
      const products = await this.digikala.getProductsForFilter(filter);
      const results = [];

      for (const product of products) {
        const validVariants = this.digikala.extractValidVariants(product, user, filter);
        if (validVariants.length > 0) {
          results.push({ product, variants: validVariants });
        }
      }

      for (const match of results) {
        const { product, variants } = match;
        const text = this.formatResultMessage(product, variants, user);
        await this.bot.sendPhoto(user.id, product.images.main.url[0], {
          caption: text,
          parse_mode: 'HTML'
        });
      }
    } catch (error) {
      console.error('❌ Failed to evaluate filter:', error);
    }
  }

  private formatResultMessage(product: any, variants: any[], user: UserSession): string {
    const t = (key: string, vars?: any) => this.i18n.t(user.language, key as any, vars);
    const link = `https://www.digikala.com${product.url.uri}`;
    const lines = [
      `<b><a href="${link}">${product.title_fa}</a></b>`
    ];

    variants.forEach((variant, i) => {
      lines.push(`
<b>${i + 1}</b>. ${variant.name}
💰 ${variant.price.selling_price.toLocaleString()} IRR
📈 ${variant.profit.toFixed(2)}%`);
    });

    return lines.join('\n');
  }
}
