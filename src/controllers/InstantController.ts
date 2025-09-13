import TelegramBot, { CallbackQuery, Message } from 'node-telegram-bot-api';
import { UserStore } from '../storage/UserStore';
import { I18nService } from '../services/i18nService';
import { DigikalaClient } from '../services/DigikalaClient';
import { UserSession } from '../types/User';
import { v4 as uuidv4 } from 'uuid';

interface InstantSession {
  step: 'source' | 'category' | 'digipay' | 'profit';
  source?: 'widget' | 'incredible';
  uri?: string;
  useDigiPay?: boolean;
  customProfit?: number;
}

const instantSessions: Record<number, InstantSession> = {};

export class InstantController {
  constructor(
    private bot: TelegramBot,
    private userStore: UserStore,
    private i18n: I18nService,
    private digikala: DigikalaClient
  ) {}

  async handleCommand(msg: Message) {
    const userId = msg.from?.id;
    if (!userId) return;

    const user = this.userStore.get(userId);
    if (!user) return;

    const t = (key: string, vars?: any) => this.i18n.t(user.language, key as any, vars);
    instantSessions[userId] = { step: 'source' };

    await this.bot.sendMessage(userId, t('FILTER_CHOOSE_SOURCE'), {
      reply_markup: {
        inline_keyboard: [[
          { text: t('FILTER_SOURCE_WIDGET'), callback_data: 'instant_source_widget' },
          { text: t('FILTER_SOURCE_INCREDIBLE'), callback_data: 'instant_source_incredible' }
        ], [
          { text: t('CANCEL'), callback_data: 'cancel' }
        ]]
      }
    });
  }

  async handleCallback(query: CallbackQuery) {
    const userId = query.from.id;
    const user = this.userStore.get(userId);
    if (!user || !query.data) return;

    const t = (key: string, vars?: any) => this.i18n.t(user.language, key as any, vars);
    const session = instantSessions[userId] ?? { step: 'source' };
    const data = query.data;

    if (data === 'instant_source_widget' || data === 'instant_source_incredible') {
      session.step = 'category';
      session.source = data.includes('widget') ? 'widget' : 'incredible';
      instantSessions[userId] = session;

      if (session.source === 'incredible') {
        const uri = '/incredible-offers/category-gold/';
        session.uri = uri;
        session.step = 'digipay';
        await this.bot.editMessageText(t('FILTER_ASK_DIGIPAY'), {
          chat_id: query.message?.chat.id,
          message_id: query.message?.message_id,
          reply_markup: {
            inline_keyboard: [[
              { text: t('YES'), callback_data: 'instant_digipay_yes' },
              { text: t('NO'), callback_data: 'instant_digipay_no' }
            ], [
              { text: t('CANCEL'), callback_data: 'cancel' }
            ]]
          }
        });
      } else {
        const categories = await this.digikala.getGoldCategories();
        const keyboard = categories.map(c => [{
          text: c.title,
          callback_data: `instant_select_category::${c.url.uri}`
        }]);

        await this.bot.editMessageText(t('SELECT_CATEGORY_FROM_WIDGET'), {
          chat_id: query.message?.chat.id,
          message_id: query.message?.message_id,
          reply_markup: {
            inline_keyboard: [...keyboard, [{ text: t('CANCEL'), callback_data: 'cancel' }]]
          }
        });
      }
    }

    if (data?.startsWith('instant_select_category::')) {
      session.uri = data.split('::')[1];
      session.step = 'digipay';
      instantSessions[userId] = session;

      await this.bot.editMessageText(t('FILTER_ASK_DIGIPAY'), {
        chat_id: query.message?.chat.id,
        message_id: query.message?.message_id,
        reply_markup: {
          inline_keyboard: [[
            { text: t('YES'), callback_data: 'instant_digipay_yes' },
            { text: t('NO'), callback_data: 'instant_digipay_no' }
          ], [
            { text: t('CANCEL'), callback_data: 'cancel' }]
        ]
        }
      });
    }

    if (data === 'instant_digipay_yes' || data === 'instant_digipay_no') {
      session.useDigiPay = data === 'instant_digipay_yes';
      session.step = 'profit';
      instantSessions[userId] = session;

      await this.bot.editMessageText(t('FILTER_ASK_PROFIT_SOURCE'), {
        chat_id: query.message?.chat.id,
        message_id: query.message?.message_id,
        reply_markup: {
          inline_keyboard: [[
            { text: t('USE_GLOBAL_PROFIT'), callback_data: 'instant_profit_global' },
            { text: t('ENTER_MANUAL_PROFIT'), callback_data: 'instant_profit_manual' }
          ], [
            { text: t('CANCEL'), callback_data: 'cancel' }]
        ]
        }
      });
    }

    if (data === 'instant_profit_global') {
      await this.runSearch(user, session, user.maxProfit);
      instantSessions[userId] = { ...session, customProfit: user.maxProfit };
    }

    if (data === 'instant_profit_manual') {
      await this.bot.editMessageText(t('FILTER_ENTER_MANUAL_PROFIT'), {
        chat_id: query.message?.chat.id,
        message_id: query.message?.message_id
      });
    }

    if (data === 'save_instant_filter') {
      const full = instantSessions[userId];
      if (!full || !full.uri) return;

      const newFilter = {
        id: uuidv4(),
        categoryUri: full.uri,
        source: full.source ?? 'widget',
        useDigiPay: full.useDigiPay ?? true,
        customProfit: full.customProfit,
        active: true,
        createdAt: Date.now()
      };

      user.filters.push(newFilter);
      this.userStore.set(userId, user);
      delete instantSessions[userId];

      await this.bot.sendMessage(userId, t('FILTER_SAVED_SUCCESS'));
    }
  }

  async handleText(msg: Message) {
    const userId = msg.from?.id;
    if (!userId || !msg.text) return;
    const session = instantSessions[userId];
    const user = this.userStore.get(userId);
    if (!session || session.step !== 'profit' || !user) return;

    const t = (key: string, vars?: any) => this.i18n.t(user.language, key as any, vars);
    const value = Number(msg.text);

    if (!isNaN(value) && value > 0 && value <= 100) {
      session.customProfit = value;
      await this.runSearch(user, session, value);
      instantSessions[userId] = session;
    } else {
      await this.bot.sendMessage(msg.chat.id, t('FILTER_INVALID_PROFIT'));
    }
  }

  private async runSearch(user: UserSession, session: InstantSession, maxProfit: number) {
    const t = (key: string, vars?: any) => this.i18n.t(user.language, key as any, vars);
    const filter = {
      id: 'instant',
      categoryUri: session.uri!,
      useDigiPay: session.useDigiPay ?? true,
      customProfit: maxProfit,
      active: true,
      source: session.source ?? 'widget',
      createdAt: Date.now()
    };

    const products = await this.digikala.getProductsForFilter(filter);
    const results = [];

    for (const product of products) {
      const variants = this.digikala.extractValidVariants(product, user, filter);
      if (variants.length > 0) results.push({ product, variants });
    }

    if (results.length === 0) {
      await this.bot.sendMessage(user.id, t('NO_MATCHING_VARIANTS_FOUND'));
    }

    for (const match of results) {
      const text = `<b><a href="https://www.digikala.com${match.product.url.uri}">${match.product.title_fa}</a></b>` +
        match.variants.map((v, i) => `\n<b>${i + 1}</b>. ${v.name}\n💰 ${v.price.selling_price.toLocaleString()} IRR\n📈 ${v.profit.toFixed(2)}%`).join('');

      await this.bot.sendPhoto(user.id, match.product.images.main.url[0], {
        caption: text,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [[
            { text: t('SAVE_AS_FILTER'), callback_data: 'save_instant_filter' },
            { text: t('CANCEL'), callback_data: 'cancel' }
          ]]
        }
      });
    }
  }
}
