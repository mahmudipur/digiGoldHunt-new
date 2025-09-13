import dotenv from 'dotenv';
dotenv.config();

import { BotLauncher } from './bot/BotLauncher';

const token = process.env.TELEGRAM_BOT_TOKEN;

if (!token) {
  console.error('❌ TELEGRAM_BOT_TOKEN is missing in .env file.');
  process.exit(1);
}

const launcher = new BotLauncher(token);
launcher.start();