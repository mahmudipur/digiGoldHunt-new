import { UserStore } from '../storage/UserStore';
import { I18nService } from '../services/i18nService';
import { DigikalaClient } from '../services/DigikalaClient';
import TelegramBot, { CallbackQuery, Message } from 'node-telegram-bot-api';
import { v4 as uuidv4 } from 'uuid';
import { Keyboards } from '../ui/Keyboards';

interface TempFilterSession {
  step: 'digipay' | 'profit' | 'edit' | 'edit_digipay' | 'edit_min_price' | 'edit_keyword' | 'edit_weight';
  source: 'widget' | 'incredible';
  uri: string;
  useDigiPay?: boolean;
  customProfit?: number;
  editIndex?: number;
  minPrice?: number;
  keyword?: string;
  minWeight?: number;
  updatedAt: number;
}

const tempSessions: Record<number, TempFilterSession> = {};
const SESSION_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes

function isSessionExpired(session: TempFilterSession): boolean {
  return Date.now() - session.updatedAt > SESSION_TIMEOUT_MS;
}

export class FiltersController {
  constructor(
    private bot: TelegramBot,
    private userStore: UserStore,
    private i18n: I18nService,
    private digikala: DigikalaClient
  ) {}

  handleCommand = async (msg: Message) => {
    const userId = msg.from?.id;
    if (!userId) return;
    const user = this.userStore.get(userId);
    if (!user) return;

    const t = (key: string, vars?: any) => this.i18n.t(user.language, key as any, vars);

    const filterButtons = Keyboards.filtersOverview(user.filters);

    await this.bot.sendMessage(userId, t('FILTERS_OVERVIEW', { count: user.filters.length }), {
      reply_markup: {
        inline_keyboard: filterButtons
      }
    });
  };

  handleCallback = async (query: CallbackQuery) => {
    const userId = query.from.id;
    const user = this.userStore.get(userId);
    if (!user || !query.data) return;

    const t = (key: string, vars?: any) => this.i18n.t(user.language, key as any, vars);

    if (query.data.startsWith('edit_filter_')) {
      const index = parseInt(query.data.split('_').pop() || '', 10);
      const filter = user.filters[index];
      if (!filter) return;
      tempSessions[userId] = {
        step: 'edit_digipay',
        source: filter.source,
        uri: filter.categoryUri,
        useDigiPay: filter.useDigiPay,
        customProfit: filter.customProfit,
        editIndex: index
      };

      await this.bot.editMessageText(t('FILTER_ASK_DIGIPAY'), {
        chat_id: query.message!.chat.id,
        message_id: query.message!.message_id,
        reply_markup: {
          inline_keyboard: [
            [
              { text: t('YES'), callback_data: 'edit_digipay_yes' },
              { text: t('NO'), callback_data: 'edit_digipay_no' }
            ],
            [
              { text: t('CANCEL'), callback_data: 'cancel' }
            ]
          ]
        }
      });
    }

    if (query.data === 'edit_digipay_yes' || query.data === 'edit_digipay_no') {
      const user = this.userStore.get(query.from.id);
      if (!user) return;
      const session = tempSessions[userId];
      if (!session || session.step !== 'edit_digipay') return;

      session.useDigiPay = query.data === 'edit_digipay_yes';
      session.step = 'edit';

      await this.bot.editMessageText(t('FILTER_ENTER_MANUAL_PROFIT'), {
        chat_id: query.message!.chat.id,
        message_id: query.message!.message_id
      });
    }

    if (query.data.startsWith('view_filter_')) {
      const index = parseInt(query.data.split('_').pop() || '', 10);
      const filter = user.filters[index];
      if (!filter) return;
      const summary = t('FILTER_DETAIL', {
        title: filter.title || '-',
        uri: filter.categoryUri,
        active: filter.active ? '✅' : '❌',
        digipay: filter.useDigiPay ? '✅' : '❌',
        profit: filter.customProfit ?? user.maxProfit
      });
      await this.bot.editMessageText(summary, {
        chat_id: query.message!.chat.id,
        message_id: query.message!.message_id,
        reply_markup: {
          inline_keyboard: [
            [
              { text: t('EDIT'), callback_data: `edit_filter_${index}` },
              { text: t('DELETE'), callback_data: `delete_filter_${index}` }
            ],
            [
              { text: filter.active ? t('DEACTIVATE') : t('ACTIVATE'), callback_data: `toggle_filter_${index}` }
            ],
            [
              { text: t('BACK_TO_FILTERS'), callback_data: 'back_to_filters' }
            ]
          ]
        }
      });
    }

    if (query.data.startsWith('edit_filter_')) {
      const index = parseInt(query.data.split('_').pop() || '', 10);
      const filter = user.filters[index];
      if (!filter) return;
      tempSessions[userId] = {
        step: 'edit',
        source: filter.source,
        uri: filter.categoryUri,
        useDigiPay: filter.useDigiPay,
        customProfit: filter.customProfit,
        editIndex: index
      };
      await this.bot.editMessageText(t('FILTER_ENTER_MANUAL_PROFIT'), {
        chat_id: query.message!.chat.id,
        message_id: query.message!.message_id
      });
    }

    if (query.data.startsWith('select_widget_category::') || query.data.startsWith('select_incredible_category::')) {
      const uri = query.data.split('::')[1];
      const source = query.data.startsWith('select_widget_category') ? 'widget' : 'incredible';
      tempSessions[userId] = { step: 'digipay', uri, source };

      await this.bot.editMessageText(t('FILTER_ASK_DIGIPAY'), {
        chat_id: query.message?.chat.id,
        message_id: query.message?.message_id,
        reply_markup: {
          inline_keyboard: Keyboards.yesNoCancel(t('YES'), t('NO'), t('CANCEL'))
        }
      });
    }

    if (query.data.startsWith('filter_digipay_')) {
      const useDigiPay = query.data === 'filter_digipay_yes';
      const session = tempSessions[userId];
      if (!session) return;
      session.useDigiPay = useDigiPay;
      session.step = 'profit';

      await this.bot.editMessageText(t('FILTER_ASK_PROFIT_SOURCE'), {
        chat_id: query.message?.chat.id,
        message_id: query.message?.message_id,
        reply_markup: {
          inline_keyboard: [
            [
              { text: t('USE_GLOBAL_PROFIT'), callback_data: 'filter_profit_global' },
              { text: t('ENTER_MANUAL_PROFIT'), callback_data: 'filter_profit_manual' }
            ],
            [
              { text: t('CANCEL'), callback_data: 'cancel' }
            ]
          ]
        }
      });
    }

    if (query.data === 'filter_profit_global') {
      const session = tempSessions[userId];
      if (!session) return;

      const newFilter = {
        id: uuidv4(),
        title: undefined,
        categoryUri: session.uri,
        source: session.source,
        useDigiPay: session.useDigiPay!,
        active: true,
        createdAt: Date.now()
      };

      user.filters.push(newFilter);
      this.userStore.set(userId, user);
      delete tempSessions[userId];

      await this.bot.editMessageText(t('FILTER_INITIALIZED_CONFIRM'), {
        chat_id: query.message?.chat.id,
        message_id: query.message?.message_id,
        reply_markup: {
          inline_keyboard: [[{ text: t('BACK_TO_FILTERS'), callback_data: 'back_to_filters' }]]
        }
      });
    }

    if (query.data === 'filter_profit_manual') {
      const session = tempSessions[userId];
      if (!session) return;

      await this.bot.editMessageText(t('FILTER_ENTER_MANUAL_PROFIT'), {
        chat_id: query.message?.chat.id,
        message_id: query.message?.message_id
      });
    }
  };

  handleText = async (msg: Message) => {
    const userId = msg.from?.id;
    if (!userId || !msg.text) return;

    const session = tempSessions[userId];
    const user = this.userStore.get(userId);
    if (!session || !user) return;

    if (isSessionExpired(session)) {
      delete tempSessions[userId];
      await this.bot.sendMessage(msg.chat.id, '❌ جلسه شما منقضی شده است. لطفاً دوباره شروع کنید.');
      return;
    }

    session.updatedAt = Date.now();

    const t = (key: string, vars?: any) => this.i18n.t(user.language, key as any, vars);
    const text = msg.text.trim();

    if (session.step === 'edit') {
      const value = Number(text);
      if (!isNaN(value) && value > 0 && value <= 100 && session.editIndex !== undefined) {
        const target = user.filters[session.editIndex];
        if (target) {
          target.customProfit = value;
          target.useDigiPay = session.useDigiPay;
          this.userStore.set(userId, user);
          await this.bot.sendMessage(msg.chat.id, t('FILTER_CREATED_SUCCESS', { profit: value }));
          session.step = 'edit_min_price';
          await this.bot.sendMessage(msg.chat.id, t('ENTER_MIN_PRICE'));
          return;
        }
      } else {
        await this.bot.sendMessage(msg.chat.id, t('FILTER_INVALID_PROFIT'));
        return;
      }
    }

    if (session.step === 'edit_min_price') {
      const minPrice = Number(text);
      if (!isNaN(minPrice) && minPrice >= 0 && session.editIndex !== undefined) {
        const target = user.filters[session.editIndex];
        if (target) {
          target.minPrice = minPrice;
          this.userStore.set(userId, user);
        }
        session.step = 'edit_keyword';
        await this.bot.sendMessage(msg.chat.id, t('ENTER_KEYWORD_OPTIONAL'));
        return;
      } else {
        await this.bot.sendMessage(msg.chat.id, t('INVALID_MIN_PRICE'));
        return;
      }
    }

    if (session.step === 'edit_keyword') {
      if (session.editIndex !== undefined) {
        const target = user.filters[session.editIndex];
        if (target) {
          target.keyword = text === '-' ? undefined : text;
          this.userStore.set(userId, user);
        }
        session.step = 'edit_weight';
        await this.bot.sendMessage(msg.chat.id, t('ENTER_MIN_WEIGHT_OPTIONAL'));
        return;
      }
    }

    if (session.step === 'edit_weight') {
      const weight = Number(text);
      if (!isNaN(weight) && weight >= 0 && session.editIndex !== undefined) {
        const target = user.filters[session.editIndex];
        if (target) {
          target.minWeight = weight;
          this.userStore.set(userId, user);
          await this.bot.sendMessage(msg.chat.id, t('FILTER_UPDATED_SUCCESSFULLY'));
        }
        delete tempSessions[userId];
        return;
      } else {
        await this.bot.sendMessage(msg.chat.id, t('INVALID_MIN_WEIGHT'));
        return;
      }
    }
  };
}
