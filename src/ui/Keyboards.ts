// src/ui/Keyboards.ts

import { InlineKeyboardButton } from 'node-telegram-bot-api';

export const Keyboards = {
  yesNoCancel: (yes: string, no: string, cancel: string): InlineKeyboardButton[][] => [
    [
      { text: yes, callback_data: 'yes' },
      { text: no, callback_data: 'no' }
    ],
    [
      { text: cancel, callback_data: 'cancel' }
    ]
  ],

  backCancel: (backData: string, backText: string, cancelText: string): InlineKeyboardButton[][] => [
    [
      { text: backText, callback_data: backData }
    ],
    [
      { text: cancelText, callback_data: 'cancel' }
    ]
  ],

  filtersOverview: (filters: { title?: string; uri: string; active: boolean }[]): InlineKeyboardButton[][] => {
    const buttons = filters.map((f, i) => [{
      text: `${f.title || f.uri} - ${f.active ? '✅' : '❌'}`,
      callback_data: `view_filter_${i}`
    }]);
    return [
      ...buttons,
      [{ text: '➕ Add New Filter', callback_data: 'add_new_filter' }],
      [{ text: '❌ Cancel', callback_data: 'cancel' }]
    ];
  }
};