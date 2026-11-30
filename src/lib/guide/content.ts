import type { Lang } from '@/lib/i18n';

/** Icons the guide can draw next to a step (matching the real buttons). */
export type GuideIcon =
  | 'plus'
  | 'search'
  | 'barcode'
  | 'sparkles'
  | 'zap'
  | 'scale'
  | 'ruler'
  | 'user'
  | 'settings'
  | 'chef'
  | 'chart'
  | 'list'
  | 'home'
  | 'palette'
  | 'heart';

export interface GuideSection {
  id: string;
  icon: GuideIcon;
  title: string;
  /** What it is for, in one sentence. */
  why: string;
  /** Where to tap, shown as a breadcrumb of button chips. */
  where: { icon?: GuideIcon; label: string }[];
  steps: string[];
  tip?: string;
}

export interface GuideContent {
  title: string;
  intro: string;
  whyLabel: string;
  whereLabel: string;
  tipLabel: string;
  contentsLabel: string;
  sections: GuideSection[];
}

const EN: GuideContent = {
  title: 'How to use Forkcast',
  intro:
    'Everything you need in two minutes. The orange + button at the bottom is the heart of the app: almost everything starts there.',
  whyLabel: 'What it’s for',
  whereLabel: 'Where',
  tipLabel: 'Tip',
  contentsLabel: 'Contents',
  sections: [
    {
      id: 'start',
      icon: 'user',
      title: 'Your profile',
      why: 'Each of you has your own diary, goals, weight and measurements. Custom foods and recipes are shared.',
      where: [{ icon: 'home', label: 'Dashboard' }, { icon: 'user', label: 'Your name, next to the date' }],
      steps: [
        'The first time you open the app, enter the household password and tap your name.',
        'On a shared phone, tap your name next to the date to switch person.',
        'The card “Name’s day” on the dashboard shows what your partner ate today.',
      ],
    },
    {
      id: 'goals',
      icon: 'settings',
      title: 'Set your goals first',
      why: 'The app needs your calorie and macro targets to show what’s left for the day.',
      where: [{ icon: 'settings', label: 'Settings' }, { label: 'Targets' }, { label: 'Calculator' }],
      steps: [
        'Enter sex, age, weight, height and how active you are.',
        'Pick a goal: lose, keep or gain weight.',
        'Tap “Save Nutrition Goals & Preferences”. Prefer your own numbers? Use “Custom Targets”.',
      ],
    },
    {
      id: 'search',
      icon: 'search',
      title: 'Log food by searching',
      why: 'The fastest way for everyday foods: 130,000 foods, Canadian products first.',
      where: [{ icon: 'search', label: 'Search bar at the bottom' }],
      steps: [
        'Type a food, for example “oatmeal” or “Kraft Dinner”.',
        'Tap a result, choose the amount (grams, pieces, servings) and tap Log.',
        '“Recents”, “Frequent” and “Pinned” tabs make repeat foods one tap.',
      ],
      tip: 'Tap the pin on a food you eat often to keep it at the top.',
    },
    {
      id: 'barcode',
      icon: 'barcode',
      title: 'Scan a barcode',
      why: 'Packaged foods with exact numbers from the label.',
      where: [{ icon: 'plus', label: '+' }, { icon: 'barcode', label: 'Barcode Scan' }],
      steps: [
        'Point the camera at the barcode; it scans by itself.',
        'Check the portion and tap Log.',
        'Not found? Tap “Add Product Details”, photograph the nutrition label and the AI fills it in. It’s saved for both of you.',
      ],
      tip: 'The barcode icon in the search bar opens the scanner too.',
    },
    {
      id: 'photo',
      icon: 'sparkles',
      title: 'Photo + description (AI)',
      why: 'For home cooking and restaurants, when there’s no barcode.',
      where: [{ icon: 'plus', label: '+' }, { icon: 'sparkles', label: 'AI Meal Scan' }],
      steps: [
        'Take a photo of your plate (or switch to “Describe Meal” and just type).',
        'Add a short note: “half portion”, “fried in butter”, “2 tbsp sour cream”. It makes the estimate much more accurate.',
        'Tap Analyze. Check each ingredient and its grams; fix anything that looks off.',
        'Tap “Confirm & Log”.',
      ],
      tip: 'Use “Refine” to say what to change, e.g. “no bread, chicken 200 g”.',
    },
    {
      id: 'quick',
      icon: 'zap',
      title: 'Quick add',
      why: 'When you already know the calories, e.g. from a menu.',
      where: [{ icon: 'plus', label: '+' }, { icon: 'zap', label: 'Quick Add Macros' }],
      steps: ['Type a name, the calories and (optionally) protein, carbs and fat.', 'Tap “Log Quick Add”.'],
    },
    {
      id: 'dashboard',
      icon: 'home',
      title: 'Read your day',
      why: 'One look tells you how much you can still eat.',
      where: [{ icon: 'home', label: 'Dashboard' }],
      steps: [
        'The ring shows calories eaten against your target; tap Remaining to see what’s left.',
        'The bars below show protein, fat and carbs.',
        'Arrows at the top move between days; swipe the header on your phone too.',
      ],
    },
    {
      id: 'log',
      icon: 'list',
      title: 'Fix or repeat entries',
      why: 'Change amounts, move food to another day, or copy a whole day.',
      where: [{ icon: 'list', label: 'Food Log' }],
      steps: [
        'Tap an entry to change the amount, date or note.',
        '“Copy Yesterday” repeats yesterday’s meals in one tap.',
        '“Select” lets you copy or delete several entries at once.',
      ],
    },
    {
      id: 'weight',
      icon: 'scale',
      title: 'Weigh yourself',
      why: 'Daily weight jumps around; the app smooths it into a real trend.',
      where: [{ icon: 'plus', label: '+' }, { icon: 'scale', label: 'Log Weigh-In' }],
      steps: [
        'Weigh in the morning, after the bathroom, before eating.',
        'After about two weeks of food and weight, Trends shows how many calories you really burn.',
      ],
    },
    {
      id: 'measurements',
      icon: 'ruler',
      title: 'Monthly measurements',
      why: 'Centimetres show changes the scale misses, like a smaller waist while weight stays the same.',
      where: [{ icon: 'plus', label: '+' }, { icon: 'ruler', label: 'Log measurements' }],
      steps: [
        'Once a month a reminder card appears on the dashboard; tap “Measure now”.',
        'Measure in the morning with a soft tape, in the same spots each time. Fill in only what you measured.',
        'See changes in Trends → Body measurements.',
      ],
    },
    {
      id: 'recipes',
      icon: 'chef',
      title: 'Recipes',
      why: 'Cook once, log portions all week. Recipes are shared with your partner.',
      where: [{ icon: 'chef', label: 'Recipes' }, { label: 'New Recipe' }],
      steps: [
        'Add the ingredients with their raw weights.',
        'Optional: enter the cooked weight of the whole pot for exact portions.',
        'Save, then log it by servings or grams.',
      ],
    },
    {
      id: 'settings',
      icon: 'palette',
      title: 'Make it yours',
      why: 'Colours, language and backups.',
      where: [{ icon: 'settings', label: 'Settings' }, { label: 'Data & Theme' }],
      steps: [
        'Pick a colour palette and dark, light or phone theme.',
        'Switch the language between English and Ukrainian.',
        'Tap “Export Backup” now and then to keep a copy of your data.',
      ],
      tip: 'Add the app to your home screen from Safari: Share → Add to Home Screen.',
    },
  ],
};

const UK: GuideContent = {
  title: 'Як користуватися Forkcast',
  intro:
    'Усе потрібне за дві хвилини. Помаранчева кнопка + внизу — серце застосунку: майже все починається з неї.',
  whyLabel: 'Навіщо',
  whereLabel: 'Де',
  tipLabel: 'Порада',
  contentsLabel: 'Зміст',
  sections: [
    {
      id: 'start',
      icon: 'user',
      title: 'Ваш профіль',
      why: 'У кожного з вас свій щоденник, цілі, вага й заміри. Власні продукти та рецепти спільні.',
      where: [{ icon: 'home', label: 'Головна' }, { icon: 'user', label: 'Ваше ім’я біля дати' }],
      steps: [
        'Під час першого запуску введіть сімейний пароль і торкніться свого імені.',
        'На спільному телефоні торкніться імені біля дати, щоб змінити людину.',
        'Картка «День: ім’я» на головній показує, що сьогодні їв(-ла) ваш партнер.',
      ],
    },
    {
      id: 'goals',
      icon: 'settings',
      title: 'Спершу налаштуйте цілі',
      why: 'Застосунку потрібні ваші цілі калорій і макросів, щоб показувати залишок на день.',
      where: [{ icon: 'settings', label: 'Налаштування' }, { label: 'Цілі' }, { label: 'Калькулятор' }],
      steps: [
        'Вкажіть стать, вік, вагу, зріст і рівень активності.',
        'Оберіть мету: схуднути, тримати вагу чи набрати.',
        'Натисніть «Зберегти цілі». Маєте свої цифри? Скористайтеся «Власні цілі».',
      ],
    },
    {
      id: 'search',
      icon: 'search',
      title: 'Запис через пошук',
      why: 'Найшвидше для звичних продуктів: 130 000 позицій, канадські товари першими.',
      where: [{ icon: 'search', label: 'Рядок пошуку внизу' }],
      steps: [
        'Введіть продукт, наприклад «вівсянка» або «oatmeal».',
        'Торкніться результату, оберіть кількість (грами, штуки, порції) і натисніть «Записати».',
        'Вкладки «Нещодавні», «Часті» й «Закріплені» дають повторити продукт одним дотиком.',
      ],
      tip: 'Назви в базі здебільшого англійською: «chicken breast», «buckwheat», «cottage cheese».',
    },
    {
      id: 'barcode',
      icon: 'barcode',
      title: 'Сканування штрихкоду',
      why: 'Упаковані продукти з точними цифрами з етикетки.',
      where: [{ icon: 'plus', label: '+' }, { icon: 'barcode', label: 'Сканувати штрихкод' }],
      steps: [
        'Наведіть камеру на штрихкод — він зчитається сам.',
        'Перевірте порцію й натисніть «Записати».',
        'Не знайдено? Натисніть «Додати дані товару», сфотографуйте етикетку — ШІ заповнить цифри. Товар збережеться для вас обох.',
      ],
      tip: 'Значок штрихкоду в рядку пошуку теж відкриває сканер.',
    },
    {
      id: 'photo',
      icon: 'sparkles',
      title: 'Фото + опис (ШІ)',
      why: 'Для домашньої їжі та ресторанів, коли немає штрихкоду.',
      where: [{ icon: 'plus', label: '+' }, { icon: 'sparkles', label: 'ШІ-скан страви' }],
      steps: [
        'Сфотографуйте тарілку (або оберіть «Описати страву» й просто напишіть).',
        'Додайте коротку нотатку: «пів порції», «смажене на маслі», «2 ст. л. сметани». Так оцінка буде значно точнішою.',
        'Натисніть «Аналізувати». Перевірте кожен інгредієнт і грами, виправте, якщо щось не так.',
        'Натисніть «Підтвердити й записати».',
      ],
      tip: 'Кнопка «Уточнити» дає сказати, що змінити: «без хліба, курки 200 г».',
    },
    {
      id: 'quick',
      icon: 'zap',
      title: 'Швидке додавання',
      why: 'Коли калорії вже відомі, наприклад з меню.',
      where: [{ icon: 'plus', label: '+' }, { icon: 'zap', label: 'Швидко додати КБЖВ' }],
      steps: ['Введіть назву, калорії та (за бажанням) білки, жири й вуглеводи.', 'Натисніть «Записати».'],
    },
    {
      id: 'dashboard',
      icon: 'home',
      title: 'Як читати свій день',
      why: 'Один погляд — і видно, скільки ще можна з’їсти.',
      where: [{ icon: 'home', label: 'Головна' }],
      steps: [
        'Кільце показує з’їдені калорії відносно цілі; «Залишилось» показує, скільки лишилося.',
        'Смужки нижче — білки, жири й вуглеводи.',
        'Стрілки вгорі перемикають дні; на телефоні можна просто гортати заголовок.',
      ],
    },
    {
      id: 'log',
      icon: 'list',
      title: 'Виправити чи повторити',
      why: 'Змінити кількість, перенести на інший день або скопіювати цілий день.',
      where: [{ icon: 'list', label: 'Щоденник' }],
      steps: [
        'Торкніться запису, щоб змінити кількість, дату чи нотатку.',
        '«Копіювати вчорашнє» повторює вчорашні страви одним дотиком.',
        '«Вибрати» дає скопіювати чи видалити кілька записів одразу.',
      ],
    },
    {
      id: 'weight',
      icon: 'scale',
      title: 'Зважування',
      why: 'Щоденна вага стрибає, а застосунок згладжує її в справжній тренд.',
      where: [{ icon: 'plus', label: '+' }, { icon: 'scale', label: 'Записати вагу' }],
      steps: [
        'Зважуйтеся зранку, після туалету, до їжі.',
        'Приблизно через два тижні записів їжі й ваги «Тренди» покажуть, скільки калорій ви насправді витрачаєте.',
      ],
    },
    {
      id: 'measurements',
      icon: 'ruler',
      title: 'Щомісячні заміри',
      why: 'Сантиметри показують те, чого не видно на вагах: наприклад, талія меншає, а вага стоїть.',
      where: [{ icon: 'plus', label: '+' }, { icon: 'ruler', label: 'Записати заміри' }],
      steps: [
        'Раз на місяць на головній з’явиться нагадування — натисніть «Виміряти зараз».',
        'Міряйте зранку м’якою стрічкою, щоразу в тих самих місцях. Заповнюйте лише те, що виміряли.',
        'Зміни дивіться в «Тренди» → «Заміри тіла».',
      ],
    },
    {
      id: 'recipes',
      icon: 'chef',
      title: 'Рецепти',
      why: 'Зварили раз — записуєте порції весь тиждень. Рецепти спільні з партнером.',
      where: [{ icon: 'chef', label: 'Рецепти' }, { label: 'Новий рецепт' }],
      steps: [
        'Додайте інгредієнти з вагою в сирому вигляді.',
        'За бажанням вкажіть вагу готової страви для точних порцій.',
        'Збережіть і записуйте порціями або грамами.',
      ],
    },
    {
      id: 'settings',
      icon: 'palette',
      title: 'Під себе',
      why: 'Кольори, мова та резервні копії.',
      where: [{ icon: 'settings', label: 'Налаштування' }, { label: 'Дані та тема' }],
      steps: [
        'Оберіть палітру та темну, світлу або «як на телефоні» тему.',
        'Перемкніть мову: English або українська.',
        'Час від часу натискайте «Зберегти копію», щоб мати копію даних.',
      ],
      tip: 'Додайте застосунок на головний екран із Safari: «Поділитися» → «На екран „Домів“».',
    },
  ],
};

export function getGuide(lang: Lang): GuideContent {
  return lang === 'uk' ? UK : EN;
}

export const GUIDE_SEEN_KEY = 'forkcast-guide-seen';
