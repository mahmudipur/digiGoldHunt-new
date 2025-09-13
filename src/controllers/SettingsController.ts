import TelegramBot, { CallbackQuery, Message } from "node-telegram-bot-api";
import { UserStore } from "../storage/UserStore";
import { I18nService } from "../services/i18nService";

interface TempSettingsSession {
  step: "credit" | "maxProfit" | "language";
  updatedAt: number;
}

const tempSettings: Record<number, TempSettingsSession> = {};
const SETTINGS_TIMEOUT_MS = 10 * 60 * 1000;

function isExpired(session: TempSettingsSession): boolean {
  return Date.now() - session.updatedAt > SETTINGS_TIMEOUT_MS;
}

export class SettingsController {
  constructor(
    private bot: TelegramBot,
    private userStore: UserStore,
    private i18n: I18nService
  ) {}

  handleCommand = async (msg: Message) => {
    const userId = msg.from?.id;

    if (!userId) return;

    let user = this.userStore.get(userId);
    if (!user) {
      user = {
        id: userId,
        filters: [],
        credit: 0,
        maxProfit: 0,
        language: "fa",
      };
      this.userStore.set(userId, user);
    }

    const t = (key: string, vars?: any) =>
      this.i18n.t(user.language, key as any, vars);

    await this.bot.sendMessage(userId, t("SETTINGS_OVERVIEW"), {
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: t("SETTINGS_CREDIT_BUTTON"),
              callback_data: "settings_credit",
            },
            {
              text: t("SETTINGS_PROFIT_BUTTON"),
              callback_data: "settings_profit",
            },
          ],
          [
            {
              text: t("SETTINGS_LANGUAGE_BUTTON"),
              callback_data: "settings_language",
            },
          ],
        ],
      },
    });
  };

  handleCallback = async (query: CallbackQuery) => {
    const userId = query.from.id;
    const user = this.userStore.get(userId);
    if (!user || !query.data) return;

    const t = (key: string, vars?: any) =>
      this.i18n.t(user.language, key as any, vars);

    if (query.data === "settings_credit") {
      tempSettings[userId] = { step: "credit", updatedAt: Date.now() };
      await this.bot.editMessageText(t("UPDATE_CREDIT_PROMPT"), {
        chat_id: query.message!.chat.id,
        message_id: query.message!.message_id,
      });
    }

    if (query.data === "settings_profit") {
      tempSettings[userId] = { step: "maxProfit", updatedAt: Date.now() };
      await this.bot.editMessageText(t("FILTER_ENTER_MANUAL_PROFIT"), {
        chat_id: query.message!.chat.id,
        message_id: query.message!.message_id,
      });
    }

    if (query.data === "settings_language") {
      tempSettings[userId] = { step: "language", updatedAt: Date.now() };
      await this.bot.editMessageText(t("SETTINGS_LANGUAGE_SELECT"), {
        chat_id: query.message!.chat.id,
        message_id: query.message!.message_id,
        reply_markup: {
          inline_keyboard: [
            [
              { text: "فارسی", callback_data: "lang_fa" },
              { text: "English", callback_data: "lang_en" },
            ],
          ],
        },
      });
    }

    if (query.data === "lang_fa" || query.data === "lang_en") {
      user.language = query.data === "lang_fa" ? "fa" : "en";
      this.userStore.set(userId, user);
      await this.bot.editMessageText(
        t("LANGUAGE_UPDATED", { lang: user.language }),
        {
          chat_id: query.message!.chat.id,
          message_id: query.message!.message_id,
        }
      );
    }
  };

  handleText = async (msg: Message) => {
    const userId = msg.from?.id;
    if (!userId || !msg.text) return;
    const session = tempSettings[userId];
    const user = this.userStore.get(userId);
    if (!session || !user) return;

    if (isExpired(session)) {
      delete tempSettings[userId];
      await this.bot.sendMessage(
        msg.chat.id,
        "❌ جلسه تنظیمات منقضی شده است. لطفاً دوباره تلاش کنید."
      );
      return;
    }

    const t = (key: string, vars?: any) =>
      this.i18n.t(user.language, key as any, vars);
    const text = msg.text.trim();
    session.updatedAt = Date.now();

    if (session.step === "credit") {
      const value = Number(text);
      if (!isNaN(value) && value >= 0) {
        user.credit = value;
        this.userStore.set(userId, user);
        await this.bot.sendMessage(
          msg.chat.id,
          t("CREDIT_UPDATE_SUCCESS", { amount: value.toLocaleString() })
        );
        delete tempSettings[userId];
      } else {
        await this.bot.sendMessage(msg.chat.id, t("CREDIT_UPDATE_INVALID"));
      }
    }

    if (session.step === "maxProfit") {
      const value = Number(text);
      if (!isNaN(value) && value >= 0 && value <= 100) {
        user.maxProfit = value;
        this.userStore.set(userId, user);
        await this.bot.sendMessage(
          msg.chat.id,
          t("FILTER_CREATED_SUCCESS", { profit: value })
        );
        delete tempSettings[userId];
      } else {
        await this.bot.sendMessage(msg.chat.id, t("FILTER_INVALID_PROFIT"));
      }
    }
  };
}
