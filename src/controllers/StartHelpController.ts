// src/controllers/StartHelpController.ts

import TelegramBot, { Message } from "node-telegram-bot-api";
import { UserStore } from "../storage/UserStore";
import { I18nService } from "../services/i18nService";

export class StartHelpController {
  constructor(
    private bot: TelegramBot,
    private userStore: UserStore,
    private i18n: I18nService
  ) {}

  async handleStart(msg: Message) {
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

    await this.bot.sendMessage(userId, t("START_DESCRIPTION"), {
      reply_markup: {
        inline_keyboard: [
          [
            { text: t("SETTINGS"), callback_data: "settings" },
            { text: t("FILTERS"), callback_data: "filters" },
            { text: t("INSTANT"), callback_data: "instant" },
          ],
          [{ text: t("LANGUAGE"), callback_data: "settings_language" }],
        ],
      },
    });
  }

  async handleHelp(msg: Message) {
    const userId = msg.from?.id;
    if (!userId) return;

    const user = this.userStore.get(userId);
    if (!user) return;
    const t = (key: string, vars?: any) =>
      this.i18n.t(user.language, key as any, vars);

    const helpText = t("HELP_TEXT");
    await this.bot.sendMessage(userId, helpText);
  }
}
