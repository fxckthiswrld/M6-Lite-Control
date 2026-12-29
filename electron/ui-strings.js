'use strict';
// The few strings of the main process: the tray menu and the file dialogs.
// Everything the renderer shows is translated there (ui-i18n.js).
const STRINGS={
 en:{
  trayTip:'M6 Lite Control — running in background',
  open:'Open M6 Lite Control',
  startup:'Start with Windows',
  exit:'Exit',
  startupError:'Windows startup',
  exportProfile:'Export HE profile',
  importProfile:layer=>`Import HE into M${layer+1}`,
  profileFilter:'HE profile JSON',
  eqRestoreFailed:'EQ restoration failed',
  backup:'Backup'
 },
 ru:{
  trayTip:'M6 Lite Control — работает в фоне',
  open:'Открыть M6 Lite Control',
  startup:'Запускать вместе с Windows',
  exit:'Выход',
  startupError:'Автозапуск с Windows',
  exportProfile:'Экспорт профиля HE',
  importProfile:layer=>`Импорт HE в M${layer+1}`,
  profileFilter:'JSON профиля HE',
  eqRestoreFailed:'Восстановление EQ не удалось',
  backup:'Резервная копия'
 }
};
const strings=language=>STRINGS[language==='ru'?'ru':'en'];
module.exports={STRINGS,strings};
