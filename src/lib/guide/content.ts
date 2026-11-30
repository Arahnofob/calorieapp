import type { Lang } from '@/lib/i18n';

/** Which picture of the real screen each guide step shows. */
export type GuideVisual =
  | 'calories'
  | 'macros'
  | 'meals'
  | 'plus'
  | 'ai'
  | 'barcode'
  | 'week'
  | 'progress'
  | 'profile';

export interface GuideStep {
  id: GuideVisual;
  title: string;
  text: string;
  tip?: string;
}

export interface GuideContent {
  title: string;
  intro: string;
  tipLabel: string;
  done: string;
  steps: GuideStep[];
}

const EN: GuideContent = {
  title: 'How to use Forkcast',
  intro: 'A one-minute tour of the Today screen. Everything else is one tap away.',
  tipLabel: 'Tip',
  done: 'Got it',
  steps: [
    {
      id: 'calories',
      title: 'Here are your calories',
      text: 'How much you’ve eaten today, your daily target, and how much is left. The bar fills up as you eat.',
      tip: 'Calories burned from Apple Health appear under the bar: set it up once in Settings → Sync & AI.',
    },
    {
      id: 'macros',
      title: 'Carbs, fat and protein',
      text: 'Grams eaten against your targets. Tap ⇄ to see what’s left instead.',
    },
    {
      id: 'meals',
      title: 'Your meals',
      text: 'Breakfast, lunch, dinner and snacks. Tap Log on a meal to add food to it. Tap a food to change the amount or delete it.',
    },
    {
      id: 'plus',
      title: 'The + button',
      text: 'Adds food to the meal that fits the time of day. Pick how you want to add it:',
    },
    {
      id: 'ai',
      title: 'Tell the AI what you’re eating',
      text: 'Take a photo of your plate, or just describe it: “2 eggs and toast with butter”. Check the grams it suggests, then tap Confirm & Log.',
      tip: 'Details like “half portion” or “fried in oil” make the estimate much better.',
    },
    {
      id: 'barcode',
      title: 'Scan a barcode',
      text: 'Point the camera at the barcode on the package; it reads by itself. Not found? Photograph the nutrition label and the AI fills it in, for both of you.',
    },
    {
      id: 'week',
      title: 'Your week',
      text: 'Tap a day to see it. Each ring fills as you reach your calories; the flame counts the days in a row you’ve logged.',
    },
    {
      id: 'progress',
      title: 'Progress',
      text: 'Weigh-ins, your weight trend and monthly body measurements. Add them with + → Log Weigh-In or Log measurements.',
    },
    {
      id: 'profile',
      title: 'Your profile',
      text: 'Tap your initial at the top right for Settings: your goals, switching person, language, colours and backups.',
      tip: 'Set your goals first: Settings → Targets → Calculator → Save.',
    },
  ],
};

const UK: GuideContent = {
  title: 'Як користуватися Forkcast',
  intro: 'Хвилинна екскурсія екраном «Сьогодні». Усе інше — за один дотик.',
  tipLabel: 'Порада',
  done: 'Зрозуміло',
  steps: [
    {
      id: 'calories',
      title: 'Тут ваші калорії',
      text: 'Скільки ви з’їли сьогодні, ваша денна ціль і скільки залишилось. Смужка заповнюється, коли ви їсте.',
      tip: 'Спалені калорії з Apple Health зʼявляються під смужкою: налаштуйте один раз у Налаштування → Синхронізація та ШІ.',
    },
    {
      id: 'macros',
      title: 'Вуглеводи, жири й білки',
      text: 'Скільки грамів з’їдено відносно цілі. Торкніться ⇄, щоб побачити залишок.',
    },
    {
      id: 'meals',
      title: 'Ваші прийоми їжі',
      text: 'Сніданок, обід, вечеря й перекуси. Торкніться «Записати» біля прийому їжі, щоб додати продукт. Торкніться продукту, щоб змінити кількість або видалити його.',
    },
    {
      id: 'plus',
      title: 'Кнопка +',
      text: 'Додає їжу до прийому, що відповідає часу доби. Оберіть, як додати:',
    },
    {
      id: 'ai',
      title: 'Розкажіть ШІ, що ви їсте',
      text: 'Сфотографуйте тарілку або просто опишіть: «2 яйця й тост з маслом». Перевірте запропоновані грами й натисніть «Підтвердити й записати».',
      tip: 'Деталі на кшталт «пів порції» чи «смажене на олії» роблять оцінку значно точнішою.',
    },
    {
      id: 'barcode',
      title: 'Скануйте штрихкод',
      text: 'Наведіть камеру на штрихкод на упаковці — він зчитається сам. Не знайдено? Сфотографуйте етикетку, і ШІ заповнить дані для вас обох.',
    },
    {
      id: 'week',
      title: 'Ваш тиждень',
      text: 'Торкніться дня, щоб його переглянути. Кільце заповнюється, коли ви досягаєте цілі калорій, а вогник рахує дні поспіль із записами.',
    },
    {
      id: 'progress',
      title: 'Прогрес',
      text: 'Зважування, тренд ваги та щомісячні заміри тіла. Додавайте через + → «Записати вагу» або «Записати заміри».',
    },
    {
      id: 'profile',
      title: 'Ваш профіль',
      text: 'Торкніться своєї літери вгорі праворуч — там налаштування: цілі, зміна людини, мова, кольори й резервні копії.',
      tip: 'Спершу налаштуйте цілі: Налаштування → Цілі → Калькулятор → Зберегти.',
    },
  ],
};

export function getGuide(lang: Lang): GuideContent {
  return lang === 'uk' ? UK : EN;
}

export const GUIDE_SEEN_KEY = 'forkcast-guide-seen';
