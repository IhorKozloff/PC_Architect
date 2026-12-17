# PC Architect — контекст для AI Build Analyzer

Срез рабочей директории на 17 декабря 2026 года. Разделы 1–4 описывают факты из кода, раздел 5 содержит предложения. В приложении A приведены все запрошенные файлы, в B дополнительно приведены провайдер, схема и тестовый маршрут. Все запрошенные пути найдены. Учтены локальные изменения package.json, package-lock.json, клиента, типов и маршрута, включая ещё не отслеживаемые Git structured.ts и build-analysis.ts.

**Главный вывод.** Сервер уже умеет проверять выбранные ID и считать сумму. Единственная реализованная аппаратная проверка сравнивает сокеты. Сохранённая сборка может иметь несовместимые сокеты. Даже пустой список issues не доказывает совместимость. Контракт ответа AI существует отдельно от редактора и движка.

Статический анализ охватывает исходники и локальные версии пакетов. Содержимое работающей БД, состояние развёртывания, ответы провайдера и результаты запуска тестов не проверялись. Seed описывает примеры, а не фактическое наполнение БД.

## 1. Каталог и модель хранения

Next.js App Router, React и TypeScript. PostgreSQL через Prisma, генератор пишет клиент в prisma/generated/prisma. Серверные модули используют prisma/prisma.ts. В src/lib/types.ts тип Component содержит id, name, price, type и socket. В PostgreSQL через Prisma это String (ключ с cuid), String, Int, ComponentType и String? соответственно. Единственное отдельное техническое поле socket допускает null для любой категории. Нет таблицы спецификаций, JSON с атрибутами или поля количества.

src/lib/constants.ts задаёт componentCategories и иконки, подписи берутся из src/config/app.config.ts. categoryIdToDbType и dbTypeToCategoryId связывают первые два столбца. Третий показывает соответствие по смыслу с enum схемы ответа AI. Готового преобразователя для него нет.

| UI | Prisma | AI | Что доступно и чего не хватает помимо общих полей |
|---|---|---|---|
| cpu | cpu | CPU | Сокет. Нет числа ядер, частот, лимитов мощности и признака встроенной графики |
| gpu | gpu | GPU | Нет отдельных полей VRAM, интерфейса, габаритов, мощности и разъёмов |
| motherboard | motherboard | MOTHERBOARD | Сокет. Нет версии BIOS, списка CPU, форм-фактора, типов памяти и слотов |
| ram | ram | RAM | Нет поколения, объёма, частоты и состава комплекта |
| storage | ssd | STORAGE | Только тип ssd. Нет ёмкости, интерфейса и форм-фактора |
| psu | psu | PSU | Нет мощности, стандарта и набора кабелей |
| case | case | CASE | Нет поддерживаемых плат, пределов длины GPU и высоты кулера |
| cooling | cooler | COOLING | Нет списка креплений, размеров и тепловых характеристик |

OTHER существует только в AI enum. В prisma/seed.ts у AMD Ryzen 7 7800X3D указаны AM5 и 39990, у NVIDIA RTX 4080 — null и 119990. Название может содержать часть характеристик, но формат строки не задан. Нет структурированных бенчмарков, требований игр, целевого разрешения или сценария использования.

### Сборка и деньги

- User связан один-ко-многим с Build через обязательный Build.userId. У Build есть id, name, totalPrice (Int, по умолчанию 0), isPublic (false), createdAt (now), связи с позициями и лайками.
- Build и Component связаны многие-ко-многим через BuildComponent с собственным id и уникальной парой buildId/componentId. Нет уникальности по типу, порядка позиций или снимка цены каждой позиции. Можно связать два разных CPU, нельзя дважды связать тот же ID.
- Like связывает User и Build с уникальной парой userId/buildId. Все указанные внешние ключи используют onDelete Cascade. Удаление компонента удаляет связи с ним. Схема не пересчитывает сохранённый итог при изменении состава или цены.
- Клиент и движок работают с number без пересчёта единиц. В карточке и итоге используется Intl.NumberFormat с русской локалью, в строке таблицы выводится число. На лендинге есть демонстрационные строки с символом $, например $39,990.00. В модели нет валюты, масштаба денежных единиц или курса. Определить валюту каталога по локали или демо нельзя.
- budget существует только как необязательный number запроса движка, сравнивается напрямую с суммой. Дробные значения не запрещены. В форме сохранения, Build и вызове из saveBuild бюджет отсутствует.

## 2. Compatibility Engine

src/lib/build-validation.server.ts → validateBuildFromCatalog принимает BuildValidationRequest (readonly componentIds и необязательный budget). Уникальные ID идут в один prisma.component.findMany с фильтром in и выборкой id, type, socket, price. Пустой список обходится без SQL. Имя не выбирается. В validateBuild передаётся исходный массив ID вместе с каталогом, поэтому повторы остаются видимыми.

src/lib/build-validation.ts → validateBuild принимает BuildValidationInput. BuildCatalogComponent разрешает type как string для проверки сторонних каталогов. Map индексирует записи по ID. Для каждого впервые встреченного найденного ID цена прибавляется до проверки типа. Неизвестный тип входит в сумму, но не заполняет слот. Лишние строки каталога игнорируются. Отсутствующие ID дают частичную сумму, повторные не увеличивают её.

BuildValidationResult содержит totalPrice, missingCategories в обозначениях UI, checks из 13 записей в порядке ниже и issues — только failed и warning. В BuildCheck есть ruleId, status, англоязычный message и необязательные componentIds. Отдельного общего статуса нет. passed означает успешную проверку конкретного правила, failed — нарушение, warning — неполноту, unknown — неопределённость.

| ruleId | Условие и результат |
|---|---|
| component-existence | failed со списком ненайденных ID, иначе passed |
| unique-component-ids | failed со списком повторённых ID по одному разу, иначе passed |
| valid-categories | failed с ID найденных записей с типом вне собственных ключей dbTypeToCategoryId, иначе passed |
| unique-categories | failed со всеми ID групп, где более одной разной позиции одного допустимого типа, иначе passed |
| completeness | warning при отсутствии любой из восьми категорий, иначе passed. В сообщении перечислены пустые слоты |
| cpu-motherboard-socket | checkSockets возвращает ID CPU и плат. Если количество любого из типов отличается от одного или сокет пуст после trim, результат unknown. После trim и toUpperCase равенство даёт passed, различие failed |
| budget | checkBudget сначала проверяет отсутствие бюджета (unknown), затем отрицательное или неконечное значение (failed), затем пропавшие ID (unknown). Сумма ≤ бюджета даёт passed, превышение failed |
| ram-compatibility | Всегда unknown, нет типа ОЗУ и поддержки платой |
| bios-compatibility | Всегда unknown, нет прошивки и матрицы поддержки CPU |
| gpu-compatibility | Всегда unknown, нет размеров и интерфейса GPU |
| psu-compatibility | Всегда unknown, нет требований питания и разъёмов |
| case-compatibility | Всегда unknown, нет зазоров и форм-факторов |
| cooler-compatibility | Всегда unknown, нет креплений и допустимых габаритов |

Последние шесть записей создаются из unsupportedChecks независимо от выбора пользователя. Например, для двух тестовых позиций AM5 с ценами 120 и 80 при бюджете 200 сумма равна 200, сокеты и бюджет проходят, completeness даёт единственное предупреждение в issues, шесть аппаратных проверок остаются unknown. Пустой запрос к чистой функции даёт сумму 0 и восемь пустых категорий. Отдельное ограничение на пустую сборку есть в saveBuild.

### Тесты по исходникам

В src/tests/unit/dashboard/buildValidation.test.ts проверяются совпадение с нормализацией регистра и пробелов, конфликт сокетов, null и пробельный сокет, выбор только CPU или только платы, неполный набор с UI ID и полный набор, повтор ID без двойного учёта, разные позиции одной категории, неизвестный тип, отсутствующий ID и неопределённый бюджет, сумма без невыбранных строк, бюджеты 199, 200, undefined и NaN при сумме 200, неопределённость неподдерживаемых проверок.

В той же директории CurrentBuild.test.tsx проверяет открытие и закрытие диалога. SaveBuildDialog.test.tsx проверяет отображение, ввод и сброс имени, доступность кнопки, отправку, pending, закрытие, уведомления, обновление и переход, сохранение открытого диалога при ошибке и восстановление defaultName. Это не проверяет реальную транзакцию. В src/tests не найдены отдельные тесты адаптера Prisma, интеграции saveBuild с движком, Gemini и анализа сборки.

## 3. Путь сборки от формы до транзакции

1. src/app/dashboard/page.tsx выводит CurrentBuild. В src/app/dashboard/components/CurrentBuild.tsx клиентский selectedByCategory имеет тип Record<string, Component | null> и начинается с пустого объекта. onSelectedComponent заменяет значение одного ключа. Редактируется локальный черновик. Загрузки существующего Build и операции обновления по buildId в этом потоке нет.
2. В той же папке Table.tsx (TableParts) открывает Add или Change. AddComponentDialogContent.tsx загружает варианты через getComponentsByCategory из src/app/dashboard/actions.ts. Сервер переводит категорию в тип, при отсутствии сопоставления возвращает пустой массив, иначе запрашивает каталог по типу с сортировкой цены по возрастанию. Собственного вызова auth в этой функции нет. ComponentCard.tsx отображает вариант. Через onSelect выбранный объект возвращается в родительское состояние.
3. TableParts суммирует price по Object.values(selectedByCategory) через reduce с нулём для пустого значения. При выборе деталей движок не вызывается.
4. Build открывает SaveBuildDialog.tsx. getComponentIds из src/lib/utils.ts исключает null, getComponentIdsString соединяет ID запятыми. Скрытое поле componentIds и name передаются в FormData через useActionState. Кнопка заблокирована без деталей и при pending. Сервер не получает цену из формы.
5. saveBuildAction разбивает строку, обрезает пробелы и убирает пустые элементы. Тонкость для некорректной формы — String(formData.get('componentIds')) при отсутствии поля даёт строку 'null'. saveBuild проверяет сессию, непустое имя и список, затем вызывает validateBuildFromCatalog без бюджета до начала транзакции.
6. **Из issues блокируют сохранение только component-existence и unique-component-ids** с общим COMPONENTS_NOT_FOUND. Конфликт сокетов, повтор категории и неполнота этому не препятствуют. prisma.$transaction создаёт Build с серверной суммой и владельцем, затем BuildComponent через createMany. После этого revalidatePath вызывается для /dashboard и /builds. В дереве src/app страницы /builds нет. Ошибки внутри try сводятся к SAVE_FAILED.
7. saveBuild возвращает buildId при успехе, но saveBuildAction оставляет только status и message типа SaveBuildFromState. Диалог отображает toast, при успехе закрывается, сбрасывает имя и выполняет router.push при redirectPath или router.refresh в обычном вызове CurrentBuild. При ошибке остаётся открытым. checks, missingCategories и issues клиенту не передаются.

### Границы доступа

src/auth.ts использует NextAuth Credentials и JWT. Идентификатор пользователя переносится через token.id в session.user.id. src/proxy.ts проверяет наличие cookie для защищённых путей и перенаправляет на /login при отсутствии. API исключён matcher и считается публичным в isPublicPath. В saveBuild выполняется auth(), владелец задаётся из сессии. Это создание новой записи. Проверки принадлежности существующего buildId для анализа или редактирования в этом потоке нет. Само наличие isPublic не определяет права на отправку данных внешнему сервису.

## 4. AI-инфраструктура

В package.json указаны @google/genai ^3.9.0 и zod ^4.6.7. В package-lock.json и локальных node_modules подтверждены соответственно 3.9.0 и 4.6.7. Клиент использует REST через fetch. Генерация схемы встроена в Zod. Контекст среды по манифесту — Next 16.3.3, React 19.2.8, next-auth 5.0.0-beta.30, @prisma/client и @prisma/adapter-pg ^7.10.0.

### Контракты и вызов

- src/lib/ai/types.ts определяет AIRequest с prompt, необязательными systemInstruction и generationConfig (temperature, maxOutputTokens, topP, topK). AIResponse содержит provider, model, text, finishReason, usage с необязательными счётчиками входа, выхода, размышлений и итога, durationMs. AIStructuredResponse<T> добавляет data. AIProviderName допускает gemini, claude, openai. В исследованном коде реализован только Gemini. Часть Gemini-интерфейсов дублируется в src/app/api/providers/gemini/types.ts и общем модуле. Файл validaitions.ts именно так назван на диске и импортирует общие типы.
- src/app/api/providers/gemini/client.ts помечен server-only. generateGeminiContent вызывает executeGeminiRequest. Отсутствие конфигурации ключа или модели приводит к CONFIGURATION_ERROR до запроса. POST к v1beta generateContent передаёт один пользовательский текст, отдельную системную инструкцию при наличии и объединённые настройки с приоритетом внутренних. Кеш отключён. model берётся из modelVersion с резервом из конфигурации. Время включает повторные попытки.
- generateGeminiStructuredContent<T extends z.ZodType> вычисляет z.toJSONSchema(schema), передаёт responseJsonSchema и responseMimeType application/json. После вызова structured.ts → parseGeminiStructuredOutput применяет JSON.parse и schema.safeParse. Обе ошибки разбора дают INVALID_RESPONSE без повтора. Возвращаются исходный текст и проверенные data типа z.infer<T>, время пересчитывается для всей операции. Конвертация схемы и разбор текста находятся за пределами withRetry. Фактическая поддержка конкретной сгенерированной схемы моделью не проверялась.
- validaitions.ts проверяет promptFeedback и только первого кандидата. Допускается STOP. MAX_TOKENS даёт OUTPUT_TRUNCATED, блокировка запроса или причины SAFETY, RECITATION, BLOCKLIST, PROHIBITED_CONTENT, SPII дают CONTENT_BLOCKED. MALFORMED_FUNCTION_CALL даёт INVALID_RESPONSE, прочие или отсутствующая причина — GENERATION_FAILED. Отсутствие кандидата или непустого текста даёт EMPTY_RESPONSE. extractGeminiText пропускает thought и соединяет части без разделителя.

### Ошибки и ожидание

AIProviderError расширяет Error полями provider, code, status и retryable (по умолчанию false), сохраняет cause. В errors.ts провайдера признак API_KEY_INVALID имеет приоритет и даёт AUTHENTICATION_ERROR. Иначе 400 → INVALID_REQUEST, 401 → AUTHENTICATION_ERROR, 403 → PERMISSION_DENIED, 404 → MODEL_NOT_FOUND, 429 → RATE_LIMIT_EXCEEDED без повтора, 500/502/503 → PROVIDER_UNAVAILABLE и 504 → TIMEOUT с повтором. Остальные статусы → UNKNOWN_ERROR.

TimeoutError и TypeError преобразуются в повторяемые TIMEOUT и NETWORK_ERROR. AbortError → REQUEST_ABORTED, SyntaxError → INVALID_RESPONSE, прочие → UNKNOWN_ERROR без повтора. Готовый AIProviderError сохраняется. response.json() предшествует проверке response.ok, поэтому невалидный JSON даже при 503 может остановить повторы. Оболочка REST приводится к TS-типу без полной Zod-проверки.

src/lib/ai/utils/retry.ts → withRetry проверяет настройки, использует минимум из maxDelayMs и baseDelayMs × 2^(номер повтора − 1). none оставляет задержку, full выбирает от нуля до неё, equal — от половины до полной. Клиент повторяет только AIProviderError с retryable, максимум два повтора после первой попытки. База 1000 мс, предел 5000 мс, equal даёт 500–1000 и 1000–2000 мс. В console.warn идут номер, задержка и код. AbortSignal.timeout(15000) создаётся на каждую попытку. Расчётный бюджет трёх таймаутов и пауз достигает 48 секунд без накладных расходов. Общего дедлайна нет.

### Схема и маршруты

src/app/api/schemas/build-analysis.ts экспортирует buildAnalysisSchema и выведенные BuildAnalysis, BuildPerformance, BuildRecommendation, ComponentCategory, RecommendationPriority, AnalysisConfidence. Здесь ComponentCategory — строка enum, одноимённый тип UI — объект id/name/icon. Все поля результата обязательны.

| Поле | Ограничение |
|---|---|
| summary | Строка длиной от 1 |
| overallScore | Целое 0–100, качественная пригодность к целевой нагрузке |
| confidence | low, medium или high, самооценка модели |
| performance | gaming, productivity, upgradePotential — каждое целое 0–100 |
| estimatedPowerConsumption | Неотрицательное число ватт под игровой нагрузкой или null |
| strengths | 1–5 непустых строк |
| recommendations | 1–5 объектов с component из enum выше, priority low/medium/high и непустым message |
| missingInformation | Массив непустых строк, допускается пустой массив |

Единственный найденный AI Route Handler — src/app/api/test/route.ts, GET /api/test. Последовательно запрашивает объяснение CPU, описание Ryzen 5 5600 и сравнение DDR4/DDR5 на украинском. temperature 1, лимиты 512/1024/1024. Локальная componentSchema содержит name, category (CPU/GPU/RAM/OTHER), description, advantages и disadvantages по 1–3 строки. comparisonSchema содержит firstComponent, secondComponent, differences из 1–5 строк и conclusion. Успех возвращает success и три полных ответа. Исключение прерывает цепочку и даёт HTTP 502 с деталями ошибки. Нет проверки сессии или квоты в обработчике. buildAnalysisSchema здесь не применяется. Рабочего маршрута анализа, вызова из dashboard и модели Prisma для AI-отчётов не найдено.

## 5. Проектные рекомендации и открытые решения

Ниже предложена будущая интеграция. Эти шаги не реализованы. Предположение о двух режимах (черновик и сохранённая сборка) требует продуктового решения, как и политика доступа к публичным сборкам, единица цены и критерии оценок.

1. **На сервере определить источник выбора.** Для черновика принимать только массив ID и при необходимости бюджет и цель. Для сохранённой сборки принимать buildId, получать состав исключительно через BuildComponent и проверять Build.userId по auth() в запросе. До определения политики публичности ограничить анализ владельцем. Проверять сессию в самом обработчике. Не принимать пользовательский userId, цену, сумму, тип, сокет или готовые вердикты как достоверные.
2. **Собрать согласованный снимок.** Проверить вход отдельной Zod-схемой, ограничить размер тела, число и длину ID, диапазон бюджета и длину цели. Использовать существующие Component, карты категорий и validateBuild. Для объяснения по моделям нужна серверная выборка с name из Component. Текущий validateBuildFromCatalog не возвращает строки и не выбирает name. Предпочтительна одна выборка с именами для движка и контекста. Сохранить исходные повторы для диагностики. Различать Build.totalPrice на момент сохранения и пересчёт по текущему каталогу. При пропавших или дублирующихся ID вернуть диагностику до платного вызова.
3. **Сохранить детерминированный результат отдельно.** Отдать UI весь BuildValidationResult, включая unknown. На сервере вычислять сумму, остаток или превышение при известном бюджете и полных ценах, категории, дубликаты и сравнение сокетов. Не выводить общую совместимость из отсутствия issues. Если появятся данные о размерах, питании и поддержке, сравнивать их правилами. При отказе Gemini оставить пользователю доступ к проверкам.
4. **Минимизировать контекст.** Передать модели типы, названия, известные сокеты, цены и сумму в одной согласованной единице, цель и бюджет при наличии, missingCategories и проверки с ruleId, status и пояснением. Для привязки использовать локальные обозначения вместо внутренних ID, включая ссылки внутри checks. Не отправлять сессию, данные User, имя сборки, лайки, служебные поля и сырые ошибки. Отделить инструкции от данных и трактовать даже названия моделей и свободный текст как недоверенный ввод.
5. **Ограничить вывод.** Переиспользовать generateGeminiStructuredContent и buildAnalysisSchema для качественных пояснений. Явно сопоставлять ssd → STORAGE и cooler → COOLING. Проверять согласованность ответа с движком после Zod. При имеющихся данных оставлять мощность null, перечислять пробелы, исключить заявления о проверенном FPS, мощности БП и совместимости BIOS. Схема требует баллы, достоинство и рекомендацию даже для почти пустой сборки. До вызова определить порог достаточности или отдельно согласовать вариант ответа без оценок. Самооценка confidence не измеряет точность.
6. **Защитить ресурсы и данные.** Публичный GET /api/test может инициировать три платные генерации и повторы. Закрыть его в рабочем окружении. Для анализа предусмотреть явный POST, защиту от межсайтовых запросов при cookie-сессии, квоты, ограничение параллелизма, токенов и общего времени. Не передавать клиенту cause, необработанные сообщения API и лишний text. Выводить проверенные строки как текст. Не позволять ответу инициировать запись в БД. Привязывать результат к версии выбора, чтобы поздний ответ не описывал уже изменённый черновик.

При будущей проверке использовать моки Prisma и fetch. Отдельные сценарии — чужой buildId и отсутствие сессии без вызова модели, смена каталога, неполная сборка, конфликт сокетов при успешном сохранении, 429 без повтора, 503 с повторами, таймаут, блокировка, обрезанный ответ, некорректный JSON, нарушение схемы и формально валидный ответ, противоречащий проверкам.


## Приложение A. Запрошенные исходники

### src/lib/types.ts

```ts
export type ComponentCategory = {
  id: string;
  name: string;
  icon: string;
};

export type Component = {
  id: string;
  name: string;
  price: number;
  type: ComponentType;
  socket: string | null;
};

export type ComponentType = 'cpu' | 'gpu' | 'ram' | 'ssd' | 'motherboard' | 'psu' | 'case' | 'cooler';

export const categoryIdToDbType: Record<string, ComponentType> = {
  cpu: 'cpu',
  gpu: 'gpu',
  ram: 'ram',
  storage: 'ssd',
  motherboard: 'motherboard',
  psu: 'psu',
  case: 'case',
  cooling: 'cooler'
};

export const dbTypeToCategoryId = {
  cpu: 'cpu',
  gpu: 'gpu',
  ram: 'ram',
  ssd: 'storage',
  motherboard: 'motherboard',
  psu: 'psu',
  case: 'case',
  cooler: 'cooling'
} as const satisfies Record<ComponentType, string>;

export type ComponentCategoryId = (typeof dbTypeToCategoryId)[ComponentType];
```

### src/lib/build-validation.ts

```ts
import { dbTypeToCategoryId, type Component, type ComponentCategoryId, type ComponentType } from './types';

const unsupportedChecks = [
  { ruleId: 'ram-compatibility', message: 'Memory type and motherboard memory support are unavailable.' },
  { ruleId: 'bios-compatibility', message: 'Motherboard firmware and CPU support data are unavailable.' },
  { ruleId: 'gpu-compatibility', message: 'Graphics card dimensions and interface specifications are unavailable.' },
  { ruleId: 'psu-compatibility', message: 'Power requirements and connector specifications are unavailable.' },
  { ruleId: 'case-compatibility', message: 'Case clearances and supported form factors are unavailable.' },
  { ruleId: 'cooler-compatibility', message: 'Cooler mounting and clearance specifications are unavailable.' }
] as const;

export type BuildValidationRule =
  | 'component-existence'
  | 'unique-component-ids'
  | 'valid-categories'
  | 'unique-categories'
  | 'completeness'
  | 'cpu-motherboard-socket'
  | 'budget'
  | (typeof unsupportedChecks)[number]['ruleId'];

export type BuildCheckStatus = 'passed' | 'warning' | 'failed' | 'unknown';

export type BuildCheck = {
  ruleId: BuildValidationRule;
  status: BuildCheckStatus;
  message: string;
  componentIds?: readonly string[];
};

export type BuildValidationRequest = {
  componentIds: readonly string[];
  budget?: number;
};

// Catalog types are checked at runtime so other data sources can use the same rules.
export type BuildCatalogComponent = Pick<Component, 'id' | 'price' | 'socket'> & { type: string };

export type BuildValidationInput = BuildValidationRequest & {
  components: readonly BuildCatalogComponent[];
};

export type BuildValidationResult = {
  checks: BuildCheck[];
  totalPrice: number;
  missingCategories: ComponentCategoryId[];
  issues: BuildCheck[];
};

function isComponentType(type: string): type is ComponentType {
  return Object.hasOwn(dbTypeToCategoryId, type);
}

function checkSockets(cpus: readonly BuildCatalogComponent[], motherboards: readonly BuildCatalogComponent[]): BuildCheck {
  const ruleId = 'cpu-motherboard-socket';
  const componentIds = [...cpus, ...motherboards].map(({ id }) => id);

  if (cpus.length !== 1 || motherboards.length !== 1) {
    return { ruleId, status: 'unknown', message: 'Select one CPU and one motherboard to compare sockets.', componentIds };
  }

  const cpuSocket = cpus[0].socket?.trim().toUpperCase();
  const motherboardSocket = motherboards[0].socket?.trim().toUpperCase();

  if (!cpuSocket || !motherboardSocket) {
    return { ruleId, status: 'unknown', message: 'Socket data is missing for the CPU or motherboard.', componentIds };
  }

  return cpuSocket === motherboardSocket
    ? { ruleId, status: 'passed', message: 'CPU and motherboard sockets match.', componentIds }
    : { ruleId, status: 'failed', message: `CPU socket ${cpuSocket} differs from motherboard socket ${motherboardSocket}.`, componentIds };
}

function checkBudget(budget: number | undefined, totalPrice: number, hasMissingComponents: boolean): BuildCheck {
  const ruleId = 'budget';

  if (budget === undefined) {
    return { ruleId, status: 'unknown', message: 'No budget was provided.' };
  }

  if (!Number.isFinite(budget) || budget < 0) {
    return { ruleId, status: 'failed', message: 'Budget must be a finite, non-negative amount.' };
  }

  if (hasMissingComponents) {
    return { ruleId, status: 'unknown', message: 'Prices are unavailable for some of the requested components.' };
  }

  return totalPrice <= budget
    ? { ruleId, status: 'passed', message: 'Selected components are within budget.' }
    : { ruleId, status: 'failed', message: 'Selected components exceed the budget.' };
}

export function validateBuild({ componentIds, budget, components }: BuildValidationInput): BuildValidationResult {
  const catalogById = new Map(components.map((component) => [component.id, component]));
  const requestedIds = new Set<string>();
  const duplicateIds = new Set<string>();
  const missingIds: string[] = [];
  const invalidCategoryIds: string[] = [];
  const byType = new Map<ComponentType, BuildCatalogComponent[]>();
  let totalPrice = 0;

  for (const id of componentIds) {
    if (requestedIds.has(id)) {
      duplicateIds.add(id);
      continue;
    }
    requestedIds.add(id);

    const component = catalogById.get(id);
    if (!component) {
      missingIds.push(id);
      continue;
    }

    totalPrice += component.price;
    if (!isComponentType(component.type)) {
      invalidCategoryIds.push(id);
      continue;
    }

    const group = byType.get(component.type) ?? [];
    group.push(component);
    byType.set(component.type, group);
  }

  const repeatedCategoryIds = [...byType.values()]
    .filter((group) => group.length > 1)
    .flatMap((group) => group.map(({ id }) => id));
  const missingCategories = Object.keys(dbTypeToCategoryId)
    .filter(isComponentType)
    .filter((type) => !byType.has(type))
    .map((type) => dbTypeToCategoryId[type]);

  const checks: BuildCheck[] = [
    missingIds.length > 0
      ? { ruleId: 'component-existence', status: 'failed', message: 'Some components were not found in the catalog.', componentIds: missingIds }
      : { ruleId: 'component-existence', status: 'passed', message: 'All requested components exist in the catalog.' },
    duplicateIds.size > 0
      ? { ruleId: 'unique-component-ids', status: 'failed', message: 'Some component IDs are repeated.', componentIds: [...duplicateIds] }
      : { ruleId: 'unique-component-ids', status: 'passed', message: 'Component IDs are unique.' },
    invalidCategoryIds.length > 0
      ? { ruleId: 'valid-categories', status: 'failed', message: 'Some components have an unsupported category.', componentIds: invalidCategoryIds }
      : { ruleId: 'valid-categories', status: 'passed', message: 'All found components have supported categories.' },
    repeatedCategoryIds.length > 0
      ? { ruleId: 'unique-categories', status: 'failed', message: 'Some categories contain more than one component.', componentIds: repeatedCategoryIds }
      : { ruleId: 'unique-categories', status: 'passed', message: 'Each category contains at most one component.' },
    missingCategories.length > 0
      ? { ruleId: 'completeness', status: 'warning', message: `Unfilled categories: ${missingCategories.join(', ')}.` }
      : { ruleId: 'completeness', status: 'passed', message: 'All build categories are filled.' },
    checkSockets(byType.get('cpu') ?? [], byType.get('motherboard') ?? []),
    checkBudget(budget, totalPrice, missingIds.length > 0),
    ...unsupportedChecks.map((check): BuildCheck => ({ ...check, status: 'unknown' }))
  ];

  return {
    checks,
    totalPrice,
    missingCategories,
    issues: checks.filter(({ status }) => status === 'failed' || status === 'warning')
  };
}
```

### src/lib/build-validation.server.ts

```ts
import { prisma } from '../../prisma/prisma';
import { validateBuild, type BuildValidationRequest, type BuildValidationResult } from './build-validation';

export async function validateBuildFromCatalog(request: BuildValidationRequest): Promise<BuildValidationResult> {
  const ids = [...new Set(request.componentIds)];
  const components = ids.length === 0 ? [] : await prisma.component.findMany({
    where: { id: { in: ids } },
    select: { id: true, type: true, socket: true, price: true }
  });

  return validateBuild({ ...request, components });
}
```

### src/app/dashboard/actions.ts

```ts
'use server';

import { categoryIdToDbType, Component } from '@/lib/types';
import { prisma } from '../../../prisma/prisma';
import { auth } from '@/auth';
import { revalidatePath } from 'next/cache';
import { appConfig } from '@/config/app.config';
import { validateBuildFromCatalog } from '@/lib/build-validation.server';

export type SaveBuildFromState = {
  status: 'idle' | 'success' | 'error',
  message?: string
};

export async function saveBuildAction(
  _prevState: SaveBuildFromState,
  formData: FormData
): Promise<SaveBuildFromState> {
  const name = String(formData.get('name') ?? '').trim();
  const componentIds = String(formData.get('componentIds'))
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

  const result = await saveBuild(name, componentIds);

  if (!result.success) {
    return {
      status: 'error',
      message: result.error
    };
  }

  return {
    status: 'success',
    message: 'Сборка успешно сохранена'
  };
}

export async function saveBuild(
  name: string,
  componentIds: string[]
): Promise<{ success: true; buildId: string } | { success: false; error: string }> {
  const session = await auth();

  if (!session?.user.id) {
    return { success: false, error: appConfig.ERRORS.SAVE_BUILD.SIGN_IN_REQUIRED };
  }

  const trimmedName = name.trim();

  if (!trimmedName) {
    return { success: false, error: appConfig.ERRORS.SAVE_BUILD.NAME_REQUIRED };
  }

  if (componentIds.length === 0) {
    return { success: false, error: appConfig.ERRORS.SAVE_BUILD.COMPONENTS_REQUIRED };
  }

  try {
    const { totalPrice, issues } = await validateBuildFromCatalog({ componentIds });

    if (issues.some(({ ruleId }) => ruleId === 'component-existence' || ruleId === 'unique-component-ids')) {
      return { success: false, error: appConfig.ERRORS.SAVE_BUILD.COMPONENTS_NOT_FOUND };
    }

    const build = await prisma.$transaction(
      async (tx) => {
        const newBuild = await tx.build.create({
          data: {
            name: trimmedName,
            totalPrice,
            userId: session.user.id
          }
        });

        await tx.buildComponent.createMany({
          data: componentIds.map(componentId => ({
            buildId: newBuild.id,
            componentId
          }))
        });

        return newBuild;
      }
    );

    revalidatePath('/dashboard');
    revalidatePath('/builds');

    return { success: true, buildId: build.id };
  } catch {
    return { success: false, error: appConfig.ERRORS.SAVE_BUILD.SAVE_FAILED };
  }
}

export async function getComponentsByCategory(categoryId: string): Promise<Component[]> {
  const dbType = categoryIdToDbType[categoryId];

  if (!dbType) {
    return [];
  }

  const components = await prisma.component.findMany({
    where: { type: dbType },
    orderBy: { price: 'asc' }
  });

  return components.map(c => ({
    id: c.id,
    type: c.type,
    name: c.name,
    price: c.price,
    socket: c.socket
  }));
}
```

### prisma/schema.prisma

```prisma
// This is your Prisma schema file,
// learn more about it in the docs: https://pris.ly/d/prisma-schema

// Get a free hosted Postgres database in seconds: `npx create-db`

generator client {
  provider = "prisma-client"
  output   = "./generated/prisma"
}

datasource db {
  provider = "postgresql"
}

model User {
  id String @id @default(cuid())
  email String @unique
  name String?
  password String

  builds Build[]
  likes Like[]

  createdAt DateTime @default(now())
}

model Component {
  id String @id @default(cuid())
  type ComponentType
  name String
  price Int

  socket String? 

  buildComponents BuildComponent[] 
}

model Build {
  id String @id @default(cuid())
  name String
  totalPrice Int @default(0)

  userId String
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  components BuildComponent[]

  isPublic Boolean @default(false)

  likes Like[]

  createdAt DateTime @default(now())
}

model BuildComponent {
  id String @id @default(cuid())
  buildId String
  build Build @relation(fields: [buildId], references: [id], onDelete: Cascade)

  componentId String
  component Component @relation(fields: [componentId], references: [id], onDelete: Cascade)

  @@unique([buildId, componentId])
}

model Like {
  id String @id @default(cuid())
  userId String
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  buildId String
  build Build @relation(fields: [buildId], references: [id], onDelete: Cascade)

  @@unique([userId, buildId])
}

enum ComponentType {
  cpu
  gpu
  ram
  ssd
  motherboard
  psu
  case
  cooler
}
```

### src/lib/ai/errors.ts

```ts
import type {
  AIErrorCode,
  AIProviderName,
} from "./types";

interface AIProviderErrorOptions {
  provider: AIProviderName;
  code: AIErrorCode;
  message: string;
  status?: number;
  retryable?: boolean;
  cause?: unknown;
}

export class AIProviderError extends Error {
  readonly provider: AIProviderName;
  readonly code: AIErrorCode;
  readonly status?: number;
  readonly retryable: boolean;

  constructor(options: AIProviderErrorOptions) {
    super(options.message, {
      cause: options.cause,
    });

    this.name = "AIProviderError";

    this.provider = options.provider;
    this.code = options.code;
    this.status = options.status;
    this.retryable = options.retryable ?? false;
  }
}
```

### src/lib/ai/types.ts

```ts
export type AIProviderName =
  | "gemini"
  | "claude"
  | "openai";

export type AIErrorCode =
  | "CONFIGURATION_ERROR"
  | "AUTHENTICATION_ERROR"
  | "PERMISSION_DENIED"
  | "INVALID_REQUEST"
  | "MODEL_NOT_FOUND"
  | "RATE_LIMIT_EXCEEDED"
  | "PROVIDER_UNAVAILABLE"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "OUTPUT_TRUNCATED"
  | "CONTENT_BLOCKED"
  | "EMPTY_RESPONSE"
  | "INVALID_RESPONSE"
  | "UNKNOWN_ERROR"
  | "REQUEST_ABORTED"
  | "GENERATION_FAILED";

  export interface GeminiPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
}

export interface GeminiContent {
  role?: string;
  parts?: GeminiPart[];
}

export interface GeminiCandidate {
  content?: GeminiContent;
  finishReason?: string;
  index?: number;
}

export interface GeminiPromptFeedback {
  blockReason?: string;
  blockReasonMessage?: string;
}

export interface GeminiUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
}

export interface GeminiGenerateContentResponse {
  candidates?: GeminiCandidate[];
  promptFeedback?: GeminiPromptFeedback;
  usageMetadata?: GeminiUsageMetadata;
  modelVersion?: string;
  responseId?: string;
}

export interface AIGenerationConfig {
  temperature?: number;
  maxOutputTokens?: number;
  topP?: number;
  topK?: number;
}

export interface AIRequest {
  prompt: string;
  systemInstruction?: string;
  generationConfig?: AIGenerationConfig;
}

export interface AIUsage {
  inputTokens?: number;
  outputTokens?: number;
  thinkingTokens?: number;
  totalTokens?: number;
}

export interface AIResponse {
  provider: AIProviderName;
  model: string;
  text: string;
  finishReason: string;
  usage: AIUsage;
  durationMs: number;
}

export interface AIStructuredResponse<T> extends AIResponse {
  data: T;
}
```

### src/lib/ai/utils/retry.ts

```ts
export type JitterStrategy =
  | "none"
  | "full"
  | "equal";

export interface RetryOptions {
  maxRetries: number;

  baseDelayMs: number;

  maxDelayMs: number;

  jitter?: JitterStrategy;

  shouldRetry: (error: unknown) => boolean;

  onRetry?: (
    error: unknown,
    retryNumber: number,
    delayMs: number
  ) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function calculateDelay(
  retryNumber: number,
  options: RetryOptions
): number {
  const exponentialDelay =
    options.baseDelayMs *
    2 ** (retryNumber - 1);

  const cappedDelay = Math.min(
    exponentialDelay,
    options.maxDelayMs
  );

  switch (options.jitter ?? "equal") {
    case "full":
      return Math.round(
        Math.random() * cappedDelay
      );

    case "equal":
      return Math.round(
        cappedDelay / 2 +
        Math.random() * (cappedDelay / 2)
      );

    case "none":
      return cappedDelay;
  }
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions
): Promise<T> {
  if (
    !Number.isInteger(options.maxRetries) ||
    options.maxRetries < 0
  ) {
    throw new RangeError(
      "maxRetries must be a non-negative integer"
    );
  }

  if (
    !Number.isFinite(options.baseDelayMs) ||
    !Number.isFinite(options.maxDelayMs) ||
    options.baseDelayMs < 0 ||
    options.maxDelayMs < options.baseDelayMs
  ) {
    throw new RangeError(
      "Invalid retry delay configuration"
    );
  }

  let retries = 0;

  while (true) {
    try {
      return await operation();
    } catch (error) {
      if (
        retries >= options.maxRetries ||
        !options.shouldRetry(error)
      ) {
        throw error;
      }

      retries++;

      const delayMs = calculateDelay(
        retries,
        options
      );

      options.onRetry?.(
        error,
        retries,
        delayMs
      );

      await sleep(delayMs);
    }
  }
}
```

## Приложение B. Gemini, схема и тестовый API

### src/app/api/providers/gemini/client.ts

```ts
import "server-only";

import { z } from "zod";





import {
  normalizeGeminiError,
  normalizeGeminiException,
} from "./errors";


import {
  parseGeminiStructuredOutput,
} from "./structured";

import type {
  GeminiGenerationConfig,
  GeminiGenerateContentRequest,
  GeminiGenerateContentResponse,
  GeminiErrorResponse,
} from "./types";
import { AIRequest, AIResponse, AIStructuredResponse } from "@/lib/ai/types";
import { AIProviderError } from "@/lib/ai/errors";
import { withRetry } from "@/lib/ai/utils/retry";
import { extractGeminiText, validateGeminiResponse } from "./validaitions";


async function executeGeminiRequest(
  request: AIRequest,
  generationConfig?: GeminiGenerationConfig
): Promise<AIResponse> {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;

  if (!apiKey || !model) {
    throw new AIProviderError({
      provider: "gemini",
      code: "CONFIGURATION_ERROR",
      message: "Missing Gemini configuration",
      retryable: false,
    });
  }

  const startTime = performance.now();

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const body: GeminiGenerateContentRequest = {
    contents: [
      {
        role: "user",
        parts: [
          {
            text: request.prompt,
          },
        ],
      },
    ],

    generationConfig: {
      ...request.generationConfig,
      ...generationConfig,
    },
  };

  if (request.systemInstruction) {
    body.systemInstruction = {
      parts: [
        {
          text: request.systemInstruction,
        },
      ],
    };
  }

  return withRetry(
    async () => {
      let response: Response;
      let data: unknown;

      try {
        response = await fetch(url, {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },

          body: JSON.stringify(body),

          signal: AbortSignal.timeout(15_000),

          cache: "no-store",
        });

        data = await response.json();
      } catch (error) {
        throw normalizeGeminiException(error);
      }

      if (!response.ok) {
        throw normalizeGeminiError(
          response.status,
          data as GeminiErrorResponse
        );
      }

      const generationData =
        data as GeminiGenerateContentResponse;

      const candidate =
        validateGeminiResponse(generationData);

      const text = extractGeminiText(candidate);

      return {
        provider: "gemini",

        model: generationData.modelVersion ?? model,

        text,

        finishReason: candidate.finishReason!,

        usage: {
          inputTokens:
            generationData.usageMetadata?.promptTokenCount,

          outputTokens:
            generationData.usageMetadata?.candidatesTokenCount,

          thinkingTokens:
            generationData.usageMetadata?.thoughtsTokenCount,

          totalTokens:
            generationData.usageMetadata?.totalTokenCount,
        },

        durationMs: Math.round(
          performance.now() - startTime
        ),
      };
    },

    {
      maxRetries: 2,

      baseDelayMs: 1000,

      maxDelayMs: 5000,

      jitter: "equal",

      shouldRetry: (error) =>
        error instanceof AIProviderError &&
        error.retryable,

      onRetry: (error, retryNumber, delayMs) => {
        console.warn("[Gemini] Retrying request", {
          retryNumber,
          delayMs,

          code:
            error instanceof AIProviderError
              ? error.code
              : "UNKNOWN_ERROR",
        });
      },
    }
  );
}


export async function generateGeminiContent(
  request: AIRequest
): Promise<AIResponse> {
  return executeGeminiRequest(request);
}


export async function generateGeminiStructuredContent<
  T extends z.ZodType
>(
  request: AIRequest,
  schema: T
): Promise<AIStructuredResponse<z.infer<T>>> {
  const startTime = performance.now();

  const responseJsonSchema = z.toJSONSchema(schema);

  const response = await executeGeminiRequest(
    request,
    {
      responseMimeType: "application/json",
      responseJsonSchema,
    }
  );

  const data = parseGeminiStructuredOutput(
    response.text,
    schema
  );

  return {
    ...response,

    data,

    durationMs: Math.round(
      performance.now() - startTime
    ),
  };
}
```

### src/app/api/providers/gemini/errors.ts

```ts

import { AIProviderError } from '@/lib/ai/errors';
import type { GeminiErrorResponse } from './types';
import { AIErrorCode } from '@/lib/ai/types';

export function normalizeGeminiError(
  status: number,
  data: GeminiErrorResponse
): AIProviderError {
  const providerError = data?.error;

  const message =
    providerError?.message ??
    'Unknown Gemini API error';

  const isInvalidApiKey = providerError?.details?.some(
    (detail) => detail.reason === 'API_KEY_INVALID'
  );

  let code: AIErrorCode = 'UNKNOWN_ERROR';
  let retryable = false;

  if (isInvalidApiKey) {
    code = 'AUTHENTICATION_ERROR';
  } else {
    switch (status) {
    case 400:
      code = 'INVALID_REQUEST';
      break;

    case 401:
      code = 'AUTHENTICATION_ERROR';
      break;

    case 403:
      code = 'PERMISSION_DENIED';
      break;

    case 404:
      code = 'MODEL_NOT_FOUND';
      break;

    case 429:
      code = 'RATE_LIMIT_EXCEEDED';
      break;

    case 500:
    case 502:
    case 503:
      code = 'PROVIDER_UNAVAILABLE';
      retryable = true;
      break;

    case 504:
      code = 'TIMEOUT';
      retryable = true;
      break;
    }
  }

  return new AIProviderError({
    provider: 'gemini',
    code,
    message,
    status,
    retryable,
    cause: data,
  });
};

export function normalizeGeminiException(
  error: unknown
): AIProviderError {
  if (error instanceof AIProviderError) {
    return error;
  }

  if (error instanceof Error) {
    switch (error.name) {
    case 'TimeoutError':
      return new AIProviderError({
        provider: 'gemini',
        code: 'TIMEOUT',
        message: 'Gemini request timed out',
        retryable: true,
        cause: error,
      });

    case 'AbortError':
      return new AIProviderError({
        provider: 'gemini',
        code: 'REQUEST_ABORTED',
        message: 'Gemini request was aborted',
        retryable: false,
        cause: error,
      });

    case 'TypeError':
      return new AIProviderError({
        provider: 'gemini',
        code: 'NETWORK_ERROR',
        message: 'Failed to connect to Gemini API',
        retryable: true,
        cause: error,
      });

    case 'SyntaxError':
      return new AIProviderError({
        provider: 'gemini',
        code: 'INVALID_RESPONSE',
        message: 'Gemini returned invalid JSON',
        retryable: false,
        cause: error,
      });
    }
  }

  return new AIProviderError({
    provider: 'gemini',
    code: 'UNKNOWN_ERROR',
    message: 'Unexpected Gemini API error',
    retryable: false,
    cause: error,
  });
}
```

### src/app/api/providers/gemini/structured.ts

```ts
import { AIProviderError } from "@/lib/ai/errors";
import { z } from "zod";


export function parseGeminiStructuredOutput<
  T extends z.ZodType
>(
  text: string,
  schema: T
): z.infer<T> {
  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new AIProviderError({
      provider: "gemini",
      code: "INVALID_RESPONSE",
      message: "Gemini returned invalid JSON",
      retryable: false,
      cause: error,
    });
  }

  const result = schema.safeParse(parsed);

  if (!result.success) {
    throw new AIProviderError({
      provider: "gemini",
      code: "INVALID_RESPONSE",
      message: "Gemini response does not match the schema",
      retryable: false,
      cause: result.error,
    });
  }

  return result.data;
}
```

### src/app/api/providers/gemini/types.ts

```ts
import { AIGenerationConfig } from "@/lib/ai/types";

export interface GeminiRequestPart {
  text: string;
}

export interface GeminiRequestContent {
  role: "user" | "model";
  parts: GeminiRequestPart[];
}

export interface GeminiPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
}

export interface GeminiContent {
  role?: string;
  parts?: GeminiPart[];
}

export interface GeminiCandidate {
  content?: GeminiContent;
  finishReason?: string;
  index?: number;
}

export interface GeminiPromptFeedback {
  blockReason?: string;
  blockReasonMessage?: string;
}

export interface GeminiUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
}

export interface GeminiGenerateContentResponse {
  candidates?: GeminiCandidate[];
  promptFeedback?: GeminiPromptFeedback;
  usageMetadata?: GeminiUsageMetadata;
  modelVersion?: string;
  responseId?: string;
}

export interface GeminiGenerationConfig extends AIGenerationConfig {
  responseMimeType?: "text/plain" | "application/json";

  responseJsonSchema?: Record<string, unknown>;
}

export interface GeminiGenerateContentRequest {
  contents: GeminiRequestContent[];

  systemInstruction?: {
    parts: GeminiRequestPart[];
  };

  generationConfig?: GeminiGenerationConfig;
}

export interface GeminiErrorDetail {
  "@type"?: string;
  reason?: string;
  domain?: string;
  message?: string;
  locale?: string;
  metadata?: Record<string, string>;
}

export interface GeminiErrorResponse {
  error: {
    code: number;
    message: string;
    status: string;
    details?: GeminiErrorDetail[];
  };
}

```

### src/app/api/providers/gemini/validaitions.ts

```ts
import { AIProviderError } from '@/lib/ai/errors';
import { GeminiCandidate, GeminiGenerateContentResponse } from '@/lib/ai/types';

export function validateGeminiResponse(
  data: GeminiGenerateContentResponse
): GeminiCandidate {
  const blockReason =
    data.promptFeedback?.blockReason;

  if (
    blockReason &&
    blockReason !== 'BLOCK_REASON_UNSPECIFIED'
  ) {
    throw new AIProviderError({
      provider: 'gemini',
      code: 'CONTENT_BLOCKED',
      message: `Prompt blocked: ${blockReason}`,
      retryable: false,
      cause: data.promptFeedback,
    });
  }

  const candidate = data.candidates?.[0];

  if (!candidate) {
    throw new AIProviderError({
      provider: 'gemini',
      code: 'EMPTY_RESPONSE',
      message: 'Gemini returned no candidates',
      retryable: false,
    });
  }

  switch (candidate.finishReason) {
  case 'STOP':
    break;

  case 'MAX_TOKENS':
    throw new AIProviderError({
      provider: 'gemini',
      code: 'OUTPUT_TRUNCATED',
      message: 'Gemini output token limit reached',
      retryable: false,
    });

  case 'SAFETY':
  case 'RECITATION':
  case 'BLOCKLIST':
  case 'PROHIBITED_CONTENT':
  case 'SPII':
    throw new AIProviderError({
      provider: 'gemini',
      code: 'CONTENT_BLOCKED',
      message: `Generation blocked: ${candidate.finishReason}`,
      retryable: false,
    });

  case 'MALFORMED_FUNCTION_CALL':
    throw new AIProviderError({
      provider: 'gemini',
      code: 'INVALID_RESPONSE',
      message: 'Gemini returned a malformed function call',
      retryable: false,
    });

  default:
    throw new AIProviderError({
      provider: 'gemini',
      code: 'GENERATION_FAILED',
      message: `Unexpected finish reason: ${candidate.finishReason ?? 'missing'
      }`,
      retryable: false,
    });
  }

  return candidate;
};

export function extractGeminiText(
  candidate: GeminiCandidate
): string {
  const text =
    candidate.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text ?? '')
      .join('') ?? '';

  if (!text.trim()) {
    throw new AIProviderError({
      provider: 'gemini',
      code: 'EMPTY_RESPONSE',
      message: 'Gemini returned no text',
      retryable: false,
    });
  }

  return text;
}
```

### src/app/api/schemas/build-analysis.ts

```ts
import { z } from 'zod';

export const scoreSchema = z
  .number()
  .int()
  .min(0)
  .max(100);

export const confidenceSchema = z.enum([
  'low',
  'medium',
  'high',
]);

export const componentCategorySchema = z.enum([
  'CPU',
  'GPU',
  'RAM',
  'MOTHERBOARD',
  'STORAGE',
  'PSU',
  'CASE',
  'COOLING',
  'OTHER',
]);

export const prioritySchema = z.enum([
  'low',
  'medium',
  'high',
]);

export const performanceSchema = z.object({
  gaming: scoreSchema.describe(
    'Qualitative gaming suitability score'
  ),

  productivity: scoreSchema.describe(
    'Qualitative productivity suitability score'
  ),

  upgradePotential: scoreSchema.describe(
    'Future hardware upgrade potential'
  ),
});

export const recommendationSchema = z.object({
  component: componentCategorySchema.describe(
    'Hardware component category'
  ),

  priority: prioritySchema.describe(
    'Importance of the recommendation'
  ),

  message: z
    .string()
    .min(1)
    .describe(
      'Clear and actionable recommendation'
    ),
});

export const buildAnalysisSchema = z.object({
  summary: z
    .string()
    .min(1)
    .describe(
      'Concise overall assessment of the PC build'
    ),

  overallScore: scoreSchema.describe(
    'Overall suitability for the intended workload. ' +
    'This is a qualitative assessment, not a benchmark result.'
  ),

  confidence: confidenceSchema.describe(
    'Self-reported confidence based on the ' +
    'completeness of the available information'
  ),

  performance: performanceSchema.describe(
    'Qualitative performance assessment'
  ),

  estimatedPowerConsumption: z
    .number()
    .min(0)
    .nullable()
    .describe(
      'Estimated system power consumption in watts ' +
      'under gaming load. Return null if information ' +
      'is insufficient.'
    ),

  strengths: z
    .array(z.string().min(1))
    .min(1)
    .max(5)
    .describe(
      'Main strengths of the PC build'
    ),

  recommendations: z
    .array(recommendationSchema)
    .min(1)
    .max(5)
    .describe(
      'Actionable hardware recommendations'
    ),

  missingInformation: z
    .array(z.string().min(1))
    .describe(
      'Information missing for a reliable assessment'
    ),
});

export type BuildAnalysis = z.infer<
  typeof buildAnalysisSchema
>;

export type BuildPerformance = z.infer<
  typeof performanceSchema
>;

export type BuildRecommendation = z.infer<
  typeof recommendationSchema
>;

export type ComponentCategory = z.infer<
  typeof componentCategorySchema
>;

export type RecommendationPriority = z.infer<
  typeof prioritySchema
>;

export type AnalysisConfidence = z.infer<
  typeof confidenceSchema
>;
```

### src/app/api/test/route.ts

```ts
import { NextResponse } from "next/server";

import { z } from "zod";

import { AIProviderError } from "@/lib/ai/errors";
import { generateGeminiContent, generateGeminiStructuredContent } from "../providers/gemini/client";


const componentSchema = z.object({
  name: z.string(),

  category: z.enum([
    "CPU",
    "GPU",
    "RAM",
    "OTHER",
  ]),

  description: z.string(),

  advantages: z.array(z.string()).min(1).max(3),

  disadvantages: z.array(z.string()).min(1).max(3),
});

const comparisonSchema = z.object({
  firstComponent: z.string(),

  secondComponent: z.string(),

  differences: z.array(z.string()).min(1).max(5),

  conclusion: z.string(),
});

export async function GET() {
  try {
    const textResponse = await generateGeminiContent({
      prompt: "Explain what a CPU is in two sentences.",

      systemInstruction: "Respond in Ukrainian.",

      generationConfig: {
        temperature: 1,
        maxOutputTokens: 512,
      },
    });

    const componentResponse =
      await generateGeminiStructuredContent(
        {
          prompt: "Describe AMD Ryzen 5 5600.",

          systemInstruction:
            "Respond in Ukrainian except for names and enum values. Do not invent specifications.",

          generationConfig: {
            temperature: 1,
            maxOutputTokens: 1024,
          },
        },
        componentSchema
      );

    const comparisonResponse =
      await generateGeminiStructuredContent(
        {
          prompt: "Compare DDR4 and DDR5 RAM.",

          systemInstruction:
            "Respond in Ukrainian. Do not invent specifications.",

          generationConfig: {
            temperature: 1,
            maxOutputTokens: 1024,
          },
        },
        comparisonSchema
      );

    return NextResponse.json({
      success: true,

      textResponse,

      componentResponse,

      comparisonResponse,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,

        error:
          error instanceof AIProviderError
            ? {
                provider: error.provider,
                code: error.code,
                message: error.message,
                status: error.status,
                retryable: error.retryable,
              }
            : {
                code: "UNKNOWN_ERROR",
                message:
                  error instanceof Error
                    ? error.message
                    : "Unknown error",
              },
      },
      {
        status: 502,
      }
    );
  }
}
```
