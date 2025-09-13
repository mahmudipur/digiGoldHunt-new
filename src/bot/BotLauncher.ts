import TelegramBot from 'node-telegram-bot-api';
import { UserStore } from '../storage/UserStore';
import { I18nService } from '../services/i18nService';
import { SettingsController } from '../controllers/SettingsController';
import { CommandRouter } from './CommandRouter';
import { FiltersController } from '../controllers/FiltersController';
import { DigikalaClient } from '../services/DigikalaClient';
import { ScheduleService } from '../services/ScheduleService';
import { InstantController } from '../controllers/InstantController';
import { StartHelpController } from '../controllers/StartHelpController';

export class BotLauncher {
  private bot: TelegramBot;
  private userStore = new UserStore();
  private i18n = new I18nService();
  private digikala = new DigikalaClient();

  constructor(private token: string) {
    this.bot = new TelegramBot(token, { polling: true });
  }

  async start() {
    const settings = new SettingsController(this.bot, this.userStore, this.i18n);
    const filters = new FiltersController(this.bot, this.userStore, this.i18n, this.digikala);
    const instant = new InstantController(this.bot, this.userStore, this.i18n, this.digikala);
    const startHelp = new StartHelpController(this.bot, this.userStore, this.i18n)
    const schedule = new ScheduleService(this.bot, this.userStore, this.i18n, this.digikala);

    const router = new CommandRouter(this.bot, settings, filters, instant, startHelp);
    router.registerCommands();

    // ✅ Run immediate filter evaluation for test
    await schedule.runOnceForAll();

    // ✅ Enable periodic evaluation (every hour by default)
    schedule.start();
  }
}
