import TelegramBot from "node-telegram-bot-api";
import { SettingsController } from "../controllers/SettingsController";
import { FiltersController } from "../controllers/FiltersController";
import { InstantController } from "../controllers/InstantController";
import { StartHelpController } from "../controllers/StartHelpController";

export class CommandRouter {
  constructor(
    private bot: TelegramBot,
    private settings: SettingsController,
    private filters: FiltersController,
    private instant: InstantController,
    private startHelp: StartHelpController
  ) {}

  registerCommands() {
    this.bot.onText(/^\/start$/, (msg) => this.startHelp.handleStart(msg));
    this.bot.onText(/^\/help$/, (msg) => this.startHelp.handleHelp(msg));
    this.bot.onText(/^\/settings$/, (msg) => this.settings.handleCommand(msg));
    this.bot.onText(/^\/filters$/, (msg) => this.filters.handleCommand(msg));
    this.bot.onText(/^\/instant$/, (msg) => this.instant.handleCommand(msg));

    this.bot.on("callback_query", (query) => {
      const data = query.data || "";
      if (data.startsWith("settings"))
        return this.settings.handleCallback(query);
      if (
        data.startsWith("add_filter") ||
        data.startsWith("view_filter") ||
        data.startsWith("toggle_filter") ||
        data.startsWith("delete_filter") ||
        data.startsWith("back_to_filters")
      )
        return this.filters.handleCallback(query);
      if (data.startsWith("instant")) return this.instant.handleCallback(query);
      if (data === "cancel")
        this.bot.deleteMessage(
          query.message!.chat.id,
          query.message!.message_id
        );
    });

    this.bot.on("message", (msg) => {
      if (msg.text?.match(/^\//)) return;
      this.settings.handleText(msg);
      
      this.instant.handleText(msg);
    });
  }
}
