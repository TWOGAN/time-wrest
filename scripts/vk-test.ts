import { closeDb } from '../src/lib/db';
import { sendVkNotification, vkConfigured, vkNotifyPeerId } from '../src/lib/vk';

/**
 * Проверка VK-уведомлений: отправляет тестовое сообщение получателю VK_NOTIFY_PEER_ID.
 * Запуск: npm run vk:test  (или npm run vk:test -- "свой текст")
 */
async function main() {
  const text = process.argv.slice(2).join(' ').trim()
    || '✅ Тестовое уведомление с сайта TIME WREST: связь с VK работает.';
  console.log(`VK-уведомления: ${vkConfigured() ? 'токен задан' : 'VK_TOKEN НЕ задан'}; получатель peer_id=${vkNotifyPeerId()}`);
  const res = await sendVkNotification(text, 'test');
  if (res.ok) {
    console.log('Отправлено в VK.');
  } else if (res.skipped) {
    console.error('VK_TOKEN не задан — сообщение записано только в data/vk-notifications.log.');
    process.exitCode = 1;
  } else {
    console.error(`Ошибка VK: ${res.error}`);
    console.error('Если код 901/902 — разрешите сообщения от сообщества (напишите сообществу первым или включите сообщения от сообществ в настройках ВК).');
    process.exitCode = 1;
  }
  closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
