'use strict';

// Funciones puras de la app: sin DOM, sin Supabase y sin leer el reloj.
// Script clásico: en el navegador quedan como globales; en Node se exportan (D-3).

// ===== Constantes (ids y claves: los valores de la base de datos) =====

const MEAL_TYPES = [
  { id: 'desayuno', name: 'Desayuno' },
  { id: 'comida', name: 'Comida' },
  { id: 'cena', name: 'Cena' },
];
// Etiquetas de todas las unidades; cada formulario acepta las de su lista (D-23)
const UNITS = {
  und: 'und.', kg: 'kg.', gr: 'gr.', l: 'l.', ml: 'ml.', cda: 'cda.', cdta: 'cdta.',
  pizca: 'pizca', vaso: 'vaso', vasito: 'vasito', taza: 'taza', diente: 'diente',
  bote: 'bote', lata: 'lata', paquete: 'paquete', chorrito: 'chorrito', loncha: 'loncha',
  sobre: 'sobre', docena: 'docena', botella: 'botella',
};
// Plural de las unidades que son palabras; las abreviaturas no cambian (D-15; 013 C-8)
const UNIT_PLURALS = {
  pizca: 'pizcas', vaso: 'vasos', vasito: 'vasitos', taza: 'tazas', diente: 'dientes',
  bote: 'botes', lata: 'latas', paquete: 'paquetes', chorrito: 'chorritos', loncha: 'lonchas',
  sobre: 'sobres', docena: 'docenas', botella: 'botellas',
};
// Orden de los desplegables de ingrediente y de artículo (013 C-10, C-11)
const INGREDIENT_UNITS = ['und', 'kg', 'gr', 'l', 'ml', 'bote', 'lata', 'paquete', 'cda', 'cdta',
  'pizca', 'chorrito', 'vaso', 'vasito', 'taza', 'diente', 'loncha', 'sobre'];
const ARTICLE_UNITS = ['und', 'kg', 'gr', 'l', 'ml', 'docena', 'bote', 'lata', 'paquete', 'botella'];

// ===== Fechas (sin toISOString: trabaja en hora local) =====

// Fecha → 'aaaa-mm-dd'
function toISODate(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

// 'aaaa-mm-dd' → fecha local a las 00:00
function fromISODate(text) {
  const [year, month, day] = text.split('-').map(Number);
  return new Date(year, month - 1, day);
}

// Suma días por calendario, no por milisegundos: respeta el cambio de hora
function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

// Lunes de la semana de la fecha
function weekStart(date) {
  return addDays(date, -((date.getDay() + 6) % 7));
}

// Mismo día del calendario (sin mirar la hora)
function isSameDay(a, b) {
  return toISODate(a) === toISODate(b);
}

// Texto de una fecha en español
function formatDate(date, options) {
  return new Intl.DateTimeFormat('es-ES', options).format(date);
}

// "lunes, 5 de enero de 2099"
function longDate(date) {
  return formatDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

// ===== Periodos ('day' | 'week' | 'month') =====

// Primer y último día visibles: el día, de lunes a domingo o las semanas completas del mes
function visibleRange(view, refDate) {
  if (view === 'day') return { from: refDate, to: refDate };
  if (view === 'week') {
    const monday = weekStart(refDate);
    return { from: monday, to: addDays(monday, 6) };
  }
  const first = new Date(refDate.getFullYear(), refDate.getMonth(), 1);
  const last = new Date(refDate.getFullYear(), refDate.getMonth() + 1, 0);
  return { from: weekStart(first), to: addDays(weekStart(last), 6) };
}

// Nuevo día de referencia al pulsar ‹ (-1) o › (1); en el mes, el día 1
function movePeriod(view, refDate, direction) {
  if (view === 'day') return addDays(refDate, direction);
  if (view === 'week') return addDays(refDate, 7 * direction);
  return new Date(refDate.getFullYear(), refDate.getMonth() + direction, 1);
}

// Título del periodo visible
function periodTitle(view, refDate) {
  if (view === 'month') return formatDate(refDate, { month: 'long', year: 'numeric' });
  if (view === 'week') {
    const { from, to } = visibleRange('week', refDate);
    return formatDate(from, { day: 'numeric', month: 'short' }) + ' – '
      + formatDate(to, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  return formatDate(refDate, { weekday: 'long', day: 'numeric', month: 'long' });
}

// ===== Rejillas del calendario ("hoy" llega como dato) =====

// Días de la vista mensual: semanas completas, con los de otros meses marcados
function monthGrid(refDate, today) {
  const { from, to } = visibleRange('month', refDate);
  const cells = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    cells.push({ date, outside: date.getMonth() !== refDate.getMonth(), isToday: isSameDay(date, today) });
  }
  return cells;
}

// Los siete días de la semana, de lunes a domingo
function weekDays(refDate, today) {
  const monday = weekStart(refDate);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return { date, isToday: isSameDay(date, today) };
  });
}

// Fecha inicial de "+ Añadir comida": el día visible en la vista diaria; hoy en las demás
function initialFormDate(view, refDate, today) {
  return view === 'day' ? refDate : today;
}

// Tope de años del panel de meses: la app solo trabaja bien con años de cuatro cifras
const PANEL_YEARS = { min: 1001, max: 9998 };

// Año con que abre el panel: el del mes visible, llevado al tope más cercano si se sale
function initialPanelYear(refDate) {
  return Math.min(Math.max(refDate.getFullYear(), PANEL_YEARS.min), PANEL_YEARS.max);
}

// Si se puede bajar (‹) o subir (›) de año desde el año del panel
function panelArrows(year) {
  return { canGoBack: year > PANEL_YEARS.min, canGoForward: year < PANEL_YEARS.max };
}

// Los doce meses del panel de un año, con el mes visible y el de hoy marcados
function monthPanel(year, refDate, today) {
  const inMonth = (date, month) => date.getFullYear() === year && date.getMonth() === month;
  return Array.from({ length: 12 }, (_, month) => ({
    month,
    label: formatDate(new Date(year, month, 1), { month: 'short' }),
    isVisible: inMonth(refDate, month),
    isToday: inMonth(today, month),
  }));
}

// Vista y día de referencia al elegir un mes del panel: el día 1 en la vista Mes.
// Solo se recargan las comidas si cambia el rango visible (no si ya estaba en ese mes en Mes).
function chooseMonth(view, refDate, year, month) {
  const sameMonth = refDate.getFullYear() === year && refDate.getMonth() === month;
  return {
    view: 'month',
    refDate: new Date(year, month, 1), // año de 4 cifras por el tope del panel (D-4)
    reload: !(view === 'month' && sameMonth),
  };
}

// ===== Textos de comidas y enlaces =====

// Clave de una comida en el mapa del periodo: 'aaaa-mm-dd|tipo'
function mealKey(isoDate, type) {
  return isoDate + '|' + type;
}

// "Plato 1 · Plato 2"
function dishNames(meal) {
  return meal.platos.map((dish) => dish.nombre).join(' · ');
}

// Título de cada plato en el detalle
function dishTitle(type, index) {
  if (type === 'desayuno') return 'Plato';
  return index === 0 ? 'Primer plato' : 'Segundo plato';
}

// ===== Cantidades: escrita (texto) y mostrada (013-unidades-fracciones) =====

// Fracciones reconocidas, como [numerador, denominador] (Definiciones)
const KNOWN_FRACTIONS = [[1, 2], [1, 3], [1, 4], [3, 4], [2, 3]];
// Caracteres de fracción que se leen como " n/d" (C-1, D-2)
const FRACTION_CHARS = { '½': ' 1/2', '⅓': ' 1/3', '¼': ' 1/4', '¾': ' 3/4', '⅔': ' 2/3' };

// Cantidad escrita → número mayor que 0, o null si no es una de las formas válidas
// (entero, decimal con coma o punto, fracción, entero con fracción menor que 1) · C-1, C-2, D-2
function parseAmountText(text) {
  const normal = String(text)
    .replace(/[½⅓¼¾⅔]/g, (char) => FRACTION_CHARS[char])
    .replace(/^ +| +$/g, '') // solo el espacio normal: un tabulador o un espacio duro dan error
    .replace(/ *\/ */g, '/')
    .replace(/ {2,}/g, ' ');
  let value = null;
  let parts;
  if (/^(\d+([.,]\d*)?|[.,]\d+)$/.test(normal)) {
    value = Number(normal.replace(',', '.'));
  } else if ((parts = normal.match(/^(\d+)\/(\d+)$/))) {
    if (Number(parts[2]) > 0) value = Number(parts[1]) / Number(parts[2]);
  } else if ((parts = normal.match(/^(\d+) (\d+)\/(\d+)$/))) {
    const [num, den] = [Number(parts[2]), Number(parts[3])];
    if (den > 0 && num < den) value = Number(parts[1]) + num / den;
  }
  return value !== null && Number.isFinite(value) && value > 0 ? value : null;
}

// Número → "1 1/2" si la parte decimal coincide (a menos de 0,001) con una fracción reconocida;
// si no, en formato español con 3 decimales como mucho (C-6, C-7, D-3)
function amountText(cantidad, useGrouping) {
  const value = Number(cantidad);
  const whole = Math.floor(value);
  const fraction = KNOWN_FRACTIONS.find(([num, den]) => Math.abs(value - whole - num / den) < 0.001);
  const number = (n) => n.toLocaleString('es-ES', useGrouping ? {} : { useGrouping: false });
  if (!fraction) return number(value);
  const text = `${fraction[0]}/${fraction[1]}`;
  return whole ? `${number(whole)} ${text}` : text;
}

// Cantidad mostrada: "1/2", "2 1/4", "0,375", "10.000" (C-6, C-7)
function formatAmount(cantidad) {
  return amountText(cantidad, true);
}

// Texto del campo al editar: como formatAmount, sin separador de miles (en el campo el punto
// es decimal: "10.000" se leería como 10) · C-5, D-3
function amountFieldText(cantidad) {
  return amountText(cantidad, false);
}

// Cantidad y unidad del formulario tras elegir una sugerencia: con las dos vacías, las del
// artículo guardado (vacías si no tiene); con alguna escrita, sin cambios (016 C-4)
function pickedAmountFields(item, quantity, unit) {
  if (quantity.trim() !== '' || unit !== '') return { quantity, unit };
  if (item.cantidad === null || item.cantidad === undefined) return { quantity: '', unit: '' };
  return { quantity: amountFieldText(item.cantidad), unit: item.unidad || '' };
}

// Cantidad de un campo: si el texto sigue siendo el del número guardado, ese número tal cual
// (0,333 se ve "1/3" y sigue 0,333); si no, la cantidad escrita · C-5, D-4
function amountFromField(text, original) {
  if (original !== null && original !== undefined && text === amountFieldText(original)) return Number(original);
  return parseAmountText(text);
}

// "1/2 kg.", "2 dientes" o '' sin cantidad; una unidad desconocida se muestra tal cual
// (007-lista-compra RF-8, D-10). Las palabras, en plural solo con más de 1 tal como se ve
// (013-unidades-fracciones C-8, D-3)
function formatQuantity(cantidad, unidad) {
  if (cantidad === null || cantidad === undefined) return '';
  const plural = roundQuantity(Number(cantidad)) > 1 && UNIT_PLURALS[unidad];
  return `${formatAmount(cantidad)} ${plural || UNITS[unidad] || unidad}`;
}

// "Harina: 0,5 kg."; sin cantidad, solo el nombre ("Sal"); una unidad desconocida se muestra tal cual
function formatIngredient(ingredient) {
  const amount = formatQuantity(ingredient.cantidad, ingredient.unidad);
  return amount ? `${ingredient.nombre}: ${amount}` : ingredient.nombre;
}

// Devuelve el enlace normalizado solo si es http/https válido; si no, null
function safeLink(text) {
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

// "¿Borrar cena del lunes, 5 de enero de 2099?"
function deleteConfirmText(meal) {
  const type = MEAL_TYPES.find((t) => t.id === meal.tipo);
  return `¿Borrar ${type.name.toLowerCase()} del ${longDate(fromISODate(meal.fecha))}?`;
}

// ===== Formulario: distribución de los platos y filas vacías =====
// Las filas y los platos llegan en bruto desde el formulario (D-6):
// row = { name, quantity, original, unit }: quantity es el texto del campo y original, el número
// guardado con que se rellenó (o null) · 013-unidades-fracciones D-5
// rawDish = { name, persons, recipe, reference, rows } (persons puede faltar: vacío, 018 D-10)

// Una fila vacía no se guarda; una cantidad que no se puede leer cuenta como dato
function isIngredientRowEmpty(row) {
  return !row.name.trim() && !row.quantity.trim() && !row.unit;
}

function dishHasData(rawDish) {
  return Boolean(rawDish.name.trim() || (rawDish.persons || '').trim()
    || rawDish.recipe.trim() || rawDish.reference.trim())
    || rawDish.rows.some((row) => !isIngredientRowEmpty(row));
}

// Títulos y visibilidad de los platos según el tipo; el desayuno solo tiene un plato
function formDishLayout(type, secondHasData) {
  const isBreakfast = type === 'desayuno';
  const blocked = isBreakfast && secondHasData;
  return {
    firstTitle: isBreakfast ? 'Plato' : 'Primer plato',
    secondTitle: 'Segundo plato (opcional)',
    secondHidden: isBreakfast && !secondHasData,
    showRemoveSecond: blocked,
    error: blocked ? 'El desayuno solo tiene un plato. Elimina el segundo plato para poder guardar.' : null,
  };
}

// ===== Personas de la receta (018-personas-receta) =====

// Texto del campo: { personas: n } si son 1-2 cifras de 1 a 99, { personas: null } si está
// vacío (o no hay campo, D-10), { invalid: true } si no vale
function personsFromField(text) {
  const clean = (text || '').trim();
  if (!clean) return { personas: null };
  const value = Number(clean);
  if (!/^\d{1,2}$/.test(clean) || value < 1) return { invalid: true };
  return { personas: value };
}

// Valor guardado: el número si es entero del 1 al 99; si no (sin clave, texto, raro), null
function savedPersons(value) {
  return Number.isInteger(value) && value >= 1 && value <= 99 ? value : null;
}

// "Para 4 personas", "Para 1 persona" o null si no hay personas válidas
function personsText(value) {
  const persons = savedPersons(value);
  if (persons === null) return null;
  return persons === 1 ? 'Para 1 persona' : `Para ${persons} personas`;
}

// ===== Personas proporcionales (031-personas-proporcionales) =====

// Paso de redondeo de cada unidad que se ajusta; las demás (pizca, chorrito, vacía, antiguas)
// no cambian. gr. y ml. dependen del tamaño (Definiciones; C-1, C-5)
const SCALE_STEPS = {
  kg: 0.05, l: 0.05, und: 1, diente: 1, loncha: 1,
  lata: 0.5, bote: 0.5, paquete: 0.5, sobre: 0.5,
  taza: 0.25, vaso: 0.25, vasito: 0.25, cda: 0.25, cdta: 0.25,
};

// Paso de una cantidad en gr. o ml.: 1 por debajo de 50, 5 hasta 500, 25 por encima (C-4)
function weightStep(value) {
  if (value < 50) return 1;
  return value <= 500 ? 5 : 25;
}

// Cantidad de la base para las personas nuevas, redondeada al paso de su unidad (la media
// exacta, hacia arriba) y con el paso como mínimo; con las personas de la base, la exacta.
// null si la fila no cambia: sin cantidad, sin personas válidas o unidad que no se ajusta
// (C-1 a C-5)
function scaledAmount(amount, fromPersons, toPersons, unit) {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (!fromPersons || !toPersons) return null;
  const isWeight = unit === 'gr' || unit === 'ml';
  if (!isWeight && !SCALE_STEPS[unit]) return null;
  if (fromPersons === toPersons) return amount;
  const value = (amount * toPersons) / fromPersons;
  const step = isWeight ? weightStep(value) : SCALE_STEPS[unit];
  const rounded = Math.round(value / step + 1e-9) * step; // 1e-9: la media exacta no se pierde
  return Math.round(Math.max(rounded, step) * 1000) / 1000; // sin restos de coma flotante
}

// ===== Formulario: validación =====

// Saltos de línea y tabuladores que pasan a espacio en el nombre del ingrediente (CL-1)
const LINE_BREAKS = /[\r\n\t\v\f\u0085\u2028\u2029]/g;

// Cambia cada salto de línea o tabulador por un espacio, sin cambiar la longitud (CL-1)
function flattenLineBreaks(text) {
  return text.replace(LINE_BREAKS, ' ');
}

// Nombre del ingrediente en una línea: sin saltos, sin espacios repetidos ni en los extremos (CL-1)
function cleanIngredientName(text) {
  return flattenLineBreaks(text).replace(/ {2,}/g, ' ').trim();
}

// Cantidad (texto del campo y número original, ver amountFromField) y unidad, las dos o
// ninguna: { cantidad, unidad, invalid } con los campos que fallan ('quantity', 'unit'). La
// comparten ingrediente y artículo (D-17). Solo espacios cuenta como vacía (013 D-5)
function checkAmount(text, original, unit, units) {
  const empty = !text.trim();
  if (empty && !unit) return { cantidad: null, unidad: null, invalid: [] };
  const cantidad = empty ? null : amountFromField(text, original);
  const invalid = [];
  if (cantidad === null) invalid.push('quantity');
  if (!units.includes(unit)) invalid.push('unit');
  return { cantidad, unidad: unit, invalid };
}

// invalid: lista de campos que fallan, { dish, field, row? } o { field: 'date' }; app.js los marca (D-6)

const INGREDIENT_ERROR = 'Completa cada ingrediente: nombre y, si lleva cantidad, cantidad mayor que 0 y unidad.';
const REFERENCE_ERROR = 'La referencia debe ser un enlace que empiece por http:// o https://';
const PERSONS_ERROR = 'Escribe las personas como un número entero del 1 al 99.';

// Valida un plato en bruto: { dish } con las claves de la base de datos, o { error, invalid }
function validateDish(rawDish, index, nameMessage) {
  const invalid = [];
  let error = null;
  const fail = (message, field, row) => {
    invalid.push(row === undefined ? { dish: index, field } : { dish: index, field, row });
    error = error || message;
  };

  const dishName = rawDish.name.trim();
  if (!dishName) fail(nameMessage, 'name');

  // Personas: después del nombre y antes de los ingredientes (018 C-5, D-3)
  const persons = personsFromField(rawDish.persons);
  if (persons.invalid) fail(PERSONS_ERROR, 'persons');

  const ingredients = [];
  rawDish.rows.forEach((row, i) => {
    if (isIngredientRowEmpty(row)) return;
    const name = cleanIngredientName(row.name);
    const amount = checkAmount(row.quantity, row.original, row.unit, INGREDIENT_UNITS);
    if (!name) fail(INGREDIENT_ERROR, 'name', i);
    amount.invalid.forEach((field) => fail(INGREDIENT_ERROR, field, i));
    // Sin cantidad ni unidad: { nombre, cantidad: null, unidad: null } (D-16)
    if (name && !amount.invalid.length) ingredients.push({ nombre: name, cantidad: amount.cantidad, unidad: amount.unidad });
  });

  const reference = rawDish.reference.trim();
  if (reference && !safeLink(reference)) fail(REFERENCE_ERROR, 'reference');

  if (error) return { error, invalid };
  const dish = { nombre: dishName, personas: persons.personas, ingredientes: ingredients, receta: rawDish.recipe.trim(), referencia: reference };
  // La marca, solo si el nombre sigue siendo equivalente al de la marca (030 C-18, D-1, D-2)
  const recipeId = keptRecipeLink(rawDish.name, rawDish.link);
  if (recipeId !== null) dish.receta_id = recipeId;
  return { dish };
}

// Valida el formulario en bruto { date, type, dishes }: { data } listo para guardar, o { error, invalid }.
// Orden actual: fecha (sale enseguida), tipo (sin marca), desayuno con dos platos y los dos platos marcados
function validateMealForm(rawForm) {
  const { date, type, dishes } = rawForm;
  if (!date) return { error: 'Elige una fecha.', invalid: [{ field: 'date' }] };
  if (!type) return { error: 'Elige el tipo: desayuno, comida o cena.', invalid: [] };

  const secondHasData = dishHasData(dishes[1]);
  const layoutError = formDishLayout(type, secondHasData).error;
  if (layoutError) return { error: layoutError, invalid: [] };

  const firstName = type === 'desayuno' ? 'Escribe el nombre del plato.' : 'Escribe el nombre del primer plato.';
  const results = [validateDish(dishes[0], 0, firstName)];
  if (secondHasData) results.push(validateDish(dishes[1], 1, 'El segundo plato necesita un nombre de receta.'));

  const failed = results.filter((r) => r.error);
  if (failed.length) return { error: failed[0].error, invalid: failed.flatMap((r) => r.invalid) };
  return { data: { fecha: date, tipo: type, platos: results.map((r) => r.dish) } };
}

// ===== Conexión y login =====

// Las claves están rellenas y no son las de la plantilla
function keysDefined(url, key) {
  return Boolean(url && key)
    && !url.includes('YOUR_URL')
    && !key.includes('YOUR_PUBLIC_KEY');
}

// Proyecto de Supabase según la dirección de la app (solo claves públicas).
// Solo http://localhost:8502 exacto usa el de pruebas; todo lo demás, el real
// (ver specs/040-entorno-pruebas/cambio.md § D-1).
const REAL_BACKEND = {
  url: 'https://beyarsihdhzpxzvsxeep.supabase.co',
  key: 'sb_publishable_BLEWWv74RigJ6Jo977E59A_2vs3nYk2',
};
const TEST_BACKEND = {
  url: 'https://dqbuosgorgrevafdizgj.supabase.co',
  key: 'sb_publishable_zrcqvTpsTs13-T1MamlEfg_bsPEu_RD',
};
const TEST_ORIGIN = 'http://localhost:8502';

function backendFor(origin) {
  const test = origin === TEST_ORIGIN;
  return { ...(test ? TEST_BACKEND : REAL_BACKEND), test };
}

// Texto de la pantalla "No se puede conectar", o null si todo va bien.
// check: { libraryLoaded, keysDefined, status, online }; status es null si el servidor no
// responde; online es navigator.onLine leído después (sin el campo, como con red).
// Los textos citan los nombres actuales de app.js.
function configMessage(check) {
  if (!check.libraryLoaded) {
    return 'No se ha podido cargar la librería de Supabase. Comprueba que el archivo supabase.js está junto a index.html.';
  }
  if (!check.keysDefined) {
    return 'Faltan las claves de Supabase. Abre app.js y rellena SUPABASE_URL y SUPABASE_PUBLIC_KEY con los datos de tu proyecto.';
  }
  if (check.status === null && check.online === false) {
    return 'No hay conexión a internet. La app entrará sola cuando vuelva.'; // 011 RF-14
  }
  if (check.status === null) {
    return 'Supabase no responde. Comprueba tu conexión a internet y que SUPABASE_URL en app.js es correcta.';
  }
  if (check.status === 401 || check.status === 403) {
    return 'Supabase rechaza la clave pública. Revisa SUPABASE_PUBLIC_KEY en app.js.';
  }
  const ok = check.status >= 200 && check.status < 300;
  return ok ? null : 'Supabase responde con un error. Prueba de nuevo en unos minutos.';
}

function loginInputError(email, password) {
  return email && password ? null : 'Escribe tu email y tu contraseña.';
}

// online: navigator.onLine, que lo pasa app.js
function isNetworkError(error, online) {
  return !online
    || error?.name === 'AuthRetryableFetchError'
    || /fetch|network|load failed/i.test(error?.message || '');
}

function translateLoginError(error, online) {
  const message = (error.message || '').toLowerCase();
  if (error.code === 'invalid_credentials' || message.includes('invalid login')) return 'Email o contraseña incorrectos.';
  if (error.code === 'email_not_confirmed') return 'Esta cuenta todavía no tiene el email confirmado.';
  if (error.code === 'validation_failed') return 'El email no tiene un formato válido.';
  if (error.status === 429 || error.code === 'over_request_rate_limit') return 'Demasiados intentos. Espera un momento y vuelve a probar.';
  if (isNetworkError(error, online)) return 'No hay conexión con el servidor. Revisa tu conexión a internet.';
  return 'No se ha podido iniciar sesión. Inténtalo de nuevo.';
}

// ===== Recuperar contraseña (002-recuperar-contrasena) =====

// Mismo texto exista o no la cuenta, para no revelar cuáles hay (RNF-3)
const RECOVERY_SENT_MESSAGE = 'Si el email es de una cuenta, te llegará un enlace para cambiar la contraseña.';

// email llega ya recortado desde app.js (RF-4)
function recoveryInputError(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? null : 'Escribe un email válido.';
}

// Los dos límites de envío dan el mismo mensaje (RF-7, CL-3)
function translateRecoveryError(error, online) {
  const code = error?.code;
  if (error?.status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return 'Demasiados intentos. Espera un momento y vuelve a probar.';
  }
  if (isNetworkError(error, online)) return 'No hay conexión con el servidor. Revisa tu conexión a internet.';
  return 'Ha ocurrido un error inesperado. Inténtalo de nuevo.';
}

const LINK_EXPIRED_MESSAGE = 'El enlace ha caducado o ya se ha usado. Pide otro.';
const PASSWORD_CHANGED_MESSAGE = 'Contraseña cambiada. Entra con la nueva.';
const SESSION_CLOSED_MESSAGE = 'La sesión se ha cerrado. Vuelve a entrar.';
const MIN_PASSWORD_LENGTH = 8;

// Primer fallo de la contraseña nueva, sin recortar espacios; cuenta caracteres, no unidades UTF-16 (RF-9)
function newPasswordError(password, repeat) {
  if (!password) return 'Escribe la contraseña nueva.';
  if ([...password].length < MIN_PASSWORD_LENGTH) return 'La contraseña debe tener al menos 8 caracteres.';
  if (password !== repeat) return 'Las contraseñas no coinciden.';
  return null;
}

const SESSION_GONE_CODES = ['session_not_found', 'session_expired', 'refresh_token_not_found',
  'refresh_token_already_used', 'user_not_found', 'bad_jwt'];

// La sesión ya no existe en el servidor; un error de red nunca lo es (RF-15, CL-6)
function isSessionGone(error) {
  if (!error || isNetworkError(error, true)) return false;
  return error.name === 'AuthSessionMissingError'
    || SESSION_GONE_CODES.includes(error.code)
    || error.status === 401 || error.status === 403;
}

// Error al guardar la contraseña nueva; linkExpired: la sesión del enlace ha caducado (RF-12, CL-6)
function translatePasswordError(error, online) {
  const result = (message, linkExpired = false) => ({ message, linkExpired });
  if (error?.code === 'weak_password') return result('El servidor no acepta esa contraseña. Prueba con otra más larga o distinta.');
  if (error?.code === 'same_password') return result('La contraseña nueva debe ser distinta de la actual.');
  if (isSessionGone(error)) return result(LINK_EXPIRED_MESSAGE, true);
  if (isNetworkError(error, online)) return result('No hay conexión con el servidor. Revisa tu conexión a internet.');
  return result('Ha ocurrido un error inesperado. Inténtalo de nuevo.');
}

// Traduce un error de Supabase a un mensaje en español (online: navigator.onLine)
function translateError(error, online) {
  if (isNetworkError(error, online)) return 'No hay conexión con el servidor. Revisa tu conexión a internet.';
  if (error?.code === '23505') return 'Ya hay otra comida con esa fecha y ese tipo.';
  if (error?.code === '23514') return 'Los datos no son válidos para guardarlos.';
  if (error?.code === 'PGRST301' || error?.code === '42501' || error?.status === 401) {
    return 'Tu sesión ha caducado o no tienes permiso. Cierra sesión y vuelve a entrar.';
  }
  return 'Ha ocurrido un error inesperado. Inténtalo de nuevo.';
}

// Avisos de duplicado del formulario, con el tipo y su concordancia (RF-42).
// kind: 'confirm' (pregunta antes de cargarla), 'editing' (aviso al cargarla) o 'error' (al guardar)
function duplicateMessage(type, kind) {
  const masculine = type === 'desayuno';
  const head = masculine ? 'Ya hay un desayuno registrado ese día' : `Ya hay una ${type} registrada ese día`;
  if (kind === 'confirm') return head + (masculine ? '. ¿Quieres editarlo?' : '. ¿Quieres editarla?') + ' Se perderá lo que has escrito.';
  if (kind === 'editing') return head + (masculine ? ': lo estás editando.' : ': la estás editando.');
  return head;
}

// Mensaje de un error al guardar: un duplicado nombra el tipo; el resto, translateError (CL-6)
function saveErrorMessage(error, type, online) {
  if (error?.code === '23505') return duplicateMessage(type, 'error');
  return translateError(error, online);
}

// Qué hacer con el aviso según el estado del canal de tiempo real:
// 'show' (mostrar el aviso), 'recover' (quitarlo y recargar) o 'none'; en modo copia, nunca
// 'show' (011-sin-conexion RF-21)
function syncStatusAction(channelStatus, noticeKind, copyMode = false) {
  if (channelStatus === 'SUBSCRIBED') return noticeKind === 'sync' ? 'recover' : 'none';
  if (channelStatus === 'CHANNEL_ERROR' || channelStatus === 'TIMED_OUT') return copyMode ? 'none' : 'show';
  return 'none';
}

// Hay otra comida en esa fecha y tipo que no es la que se edita
function isOtherMeal(existing, editingId) {
  return !!existing && existing.id !== editingId;
}

// La edición no cambió ninguna fila: la otra persona la borró
function wasDeleted(updatedRows) {
  return updatedRows.length === 0;
}

// Datos de autenticación que trae la dirección (hash: "#…", search: "?…"):
// 'recovery' (enlace de recuperación válido), 'error' (enlace caducado o ya usado) o 'none' (RF-16)
const AUTH_ERROR_PARAMS = ['error', 'error_code', 'error_description'];

function readAuthLink(hash, search) {
  const hashParams = new URLSearchParams(hash.replace(/^#/, ''));
  const searchParams = new URLSearchParams(search);
  const hasError = AUTH_ERROR_PARAMS.some((name) => hashParams.has(name) || searchParams.has(name));
  if (hasError) return { kind: 'error' };
  if (hashParams.has('access_token') && hashParams.get('type') === 'recovery') return { kind: 'recovery' };
  return { kind: 'none' };
}

// Dirección de la app sin el "#…" ni los parámetros de error del enlace; conserva el resto (RF-16)
function urlWithoutAuthData(pathname, search) {
  const params = new URLSearchParams(search);
  AUTH_ERROR_PARAMS.forEach((name) => params.delete(name));
  const rest = params.toString();
  return rest ? `${pathname}?${rest}` : pathname;
}

// Dirección a la que vuelve el enlace de recuperación: sin index.html; en la raíz, solo el
// origen, como está en Redirect URLs (RNF-4, D-8)
function recoveryRedirect(origin, pathname) {
  const path = pathname.replace(/index\.html$/, '');
  return path === '/' ? origin : origin + path;
}

// Pantalla al arrancar: link es el tipo de readAuthLink, linkOk dice si supabase-js aceptó el
// enlace, pending es la marca de un cambio de contraseña a medias (D-4) o null.
// closeSession: hay que cerrar la sesión de este dispositivo antes de mostrarla (CL-1, CL-4)
function startScreen({ link, linkOk, hasSession, pending }) {
  if (link === 'recovery' && linkOk && hasSession) return { screen: 'newPassword', closeSession: false }; // RF-8, CL-7
  if (link === 'error' || link === 'recovery') return { screen: 'linkExpired', closeSession: hasSession }; // CL-1
  if (pending) return { screen: 'linkExpired', closeSession: hasSession }; // CL-4
  if (hasSession) return { screen: 'app', closeSession: false }; // 000-base RF-9
  return { screen: 'login', closeSession: false };
}

// Qué hacer con un evento de sesión de supabase-js: 'app' (abrir el calendario),
// 'sessionClosed' (login con el aviso de RF-15) o 'none'
function authEventScreen(event, { onNewPassword, signingOut }) {
  if (event === 'SIGNED_OUT') return signingOut ? 'none' : 'sessionClosed'; // RF-15
  if (event === 'SIGNED_IN') return onNewPassword || signingOut ? 'none' : 'app'; // 000-base RF-4
  return 'none';
}

// 004-edicion-simultanea: otros formularios abiertos (peers) y su caducidad (D-4, D-6)
const PEER_REFRESH_MS = 8000; // cada cuánto se reanuncia el formulario propio
const PEER_MAX_AGE_MS = 20000; // sin reanuncio en este tiempo, el peer caduca (RNF-4)
const PEER_CHECK_MS = 2000; // cada cuánto se revisa la caducidad
const PEER_LEAVE_GRACE_MS = 1500; // margen tras salir, para que un guardado pase a RF-3 (RF-6)

// true si los dos tienen fecha y tipo elegidos y son iguales
function sameSlot(a, b) {
  if (!a || !b || !a.date || !a.type || !b.date || !b.type) return false;
  return a.date === b.date && a.type === b.type;
}

// Peers vigentes: vistos hace como mucho PEER_MAX_AGE_MS y, si salieron, dentro del margen
function activePeers(peers, now) {
  return peers.filter((p) => now - p.seenAt <= PEER_MAX_AGE_MS
    && (p.goneAt === undefined || now - p.goneAt <= PEER_LEAVE_GRACE_MS));
}

// true si el formulario propio coincide con algún peer vigente (RF-1, RF-6)
function hasMatch(own, peers, now) {
  return activePeers(peers, now).some((p) => sameSlot(own, p));
}

// true si es un mensaje "form" bien formado: anuncio { key, date, type, seq } o salida { key, seq, gone: true } (D-3)
function isFormMessage(message) {
  if (!message || typeof message !== 'object') return false;
  if (typeof message.key !== 'string' || message.key === '') return false;
  if (!Number.isInteger(message.seq) || message.seq < 0) return false;
  if (message.gone === true) return true;
  return typeof message.date === 'string' && message.date !== ''
    && typeof message.type === 'string' && message.type !== '';
}

// Peers que se recuerdan: los vigentes y las salidas de hace PEER_MAX_AGE_MS o menos (guardan su seq)
function keptPeers(peers, now) {
  const active = new Set(activePeers(peers, now));
  return peers.filter((p) => active.has(p)
    || (p.goneAt !== undefined && now - p.goneAt <= PEER_MAX_AGE_MS));
}

// Lista nueva de peers tras recibir un mensaje "form" de otro formulario (D-3); no modifica la que recibe
function updatePeers(peers, message, ownKey, now) {
  const kept = keptPeers(peers, now);
  if (!isFormMessage(message) || message.key === ownKey) return kept;
  const old = kept.find((p) => p.key === message.key);
  if (old && old.seq >= message.seq) return kept; // atrasado o repetido
  const others = kept.filter((p) => p !== old);
  const { key, seq } = message;
  if (message.gone !== true) {
    return [...others, { key, date: message.date, type: message.type, seq, seenAt: now }];
  }
  const left = old
    ? { ...old, seq, goneAt: old.goneAt === undefined ? now : old.goneAt }
    : { key, seq, seenAt: now, goneAt: now }; // clave desconocida: sin fecha ni tipo, no coincide
  return [...others, left];
}

// Qué mensaje "form" enviar ahora, sin key ni seq (D-3, D-8): anuncio con fecha y tipo si el
// formulario está abierto y a la vista; si no, salida si estaba anunciado o null (RF-1, RF-6, RNF-5).
// El primer anuncio tras no estar anunciado siempre pide respuesta (hello), para no perderla
function formMessage({ open, date, type, visible, announced, hello }) {
  if (open && visible && date && type) return { date, type, hello: Boolean(hello || !announced) };
  return announced ? { gone: true } : null;
}

// true si hay que contestar: anuncio válido de otro formulario que pide respuesta (RF-1)
function needsReply(message, ownKey) {
  return isFormMessage(message) && message.gone !== true
    && message.key !== ownKey && message.hello === true;
}

// 004-edicion-simultanea: textos de los avisos (RF-1, RF-3)
const MATCH_MESSAGE = 'Esta comida también se está editando en otro sitio.';
const SAVED_ELSEWHERE_MESSAGE = 'Esta comida se ha guardado desde otro sitio. Cambia el día o el tipo para poder guardar la tuya.';

// Qué aviso toca y si "Guardar" queda desactivado (RF-3, RF-4, RF-7, RF-8, CL-3, 000-base RF-36)
function matchNotice({ match, savedElsewhere, saving }) {
  let text = null;
  if (savedElsewhere) text = SAVED_ELSEWHERE_MESSAGE;
  else if (match) text = MATCH_MESSAGE;
  return { text, saveDisabled: Boolean(savedElsewhere || saving) };
}

// Qué hacer con lo que devuelve guardar_comida_si_no_cambio (CL-4, CL-5)
function saveOutcome(result) {
  if (result === 'guardada') return 'saved';
  if (result === 'cambiada') return 'changed';
  if (result === 'borrada') return 'deleted';
  return 'error';
}

// Igualdad por contenido: el orden de las claves no cuenta, el de las listas sí (D-12)
function sameContent(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameContent(a[k], b[k]));
}

// true si la comida de la fecha y el tipo del formulario se ha guardado desde que
// el formulario supo lo que había en ellos (RF-3, D-12); una borrada no cuenta (CL-5)
function savedSince(seen, slot, current) {
  if (!seen || !sameSlot(seen, slot) || !current) return false;
  if (!seen.meal) return true;
  if (seen.meal.id !== current.id) return true;
  return !sameContent(seen.meal.platos, current.platos);
}

// true si, con el aviso de RF-3, el cambio de fecha o tipo cuenta para RF-5: otro tipo, u
// otra fecha no vacía (también una intermedia al teclear). Se compara siempre con prev, la
// fecha y el tipo que había al llegar el aviso (CL-7: el mismo día y tipo no cuenta)
function leavesSlot(prev, next) {
  if (next.type !== prev.type) return true;
  return next.date !== '' && next.date !== prev.date;
}

// ===== Lista de la compra (007-lista-compra) =====
// Artículo como llega de la base de datos: { id, nombre, cantidad, unidad, lista, tachado }

const MAX_ARTICLE_NAME = 200; // caracteres del nombre (RF-13, RF-14)
const MAX_SUGGESTIONS = 5; // sugerencias bajo el campo rápido (RF-21)
const ARTICLE_NAME_ERROR = 'Escribe el nombre del artículo.';
const ARTICLE_QUANTITY_ERROR = 'Indica la cantidad (mayor que 0) y la unidad, o deja las dos vacías.';

// Valida el formulario de artículo (añadir o editar, RF-29): { data } con las claves de la base de
// datos, o { error, invalid } con los campos que fallan ('name', 'quantity', 'unit'). Con los dos
// fallos se marcan todos y sale el mensaje del nombre (RF-16, RF-17, RF-18, CL-7)
function validateArticleForm({ name, quantity, original, unit }) {
  const invalid = [];
  const nombre = cleanIngredientName(name);
  if (!nombre) invalid.push('name');

  const amount = checkAmount(quantity, original, unit, ARTICLE_UNITS);
  invalid.push(...amount.invalid);

  if (invalid.length) {
    return { error: invalid[0] === 'name' ? ARTICLE_NAME_ERROR : ARTICLE_QUANTITY_ERROR, invalid };
  }
  return { data: { nombre, cantidad: amount.cantidad, unidad: amount.unidad } };
}

// Clave de "Nombre equivalente": sin espacios sobrantes, en minúsculas y sin acentos salvo la ñ.
// Misma regla que public.clave_articulo (D-2) · RF-19, RF-20, RF-30, CL-6
function articleKey(name) {
  return cleanIngredientName(name).normalize('NFC').toLowerCase()
    .replace(/ñ/g, '\u0001').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0001/g, 'ñ');
}

const ARTICLE_COLLATOR = new Intl.Collator('es', { sensitivity: 'base' });

// Orden alfabético español, sin distinguir mayúsculas ni tildes; la ñ va después de la n (RF-7)
function compareArticles(a, b) {
  return ARTICLE_COLLATOR.compare(a.nombre, b.nombre);
}

// Las dos listas en orden, con los tachados al final de Por comprar, y sus cuentas (RF-6, RF-7, RF-41)
function shoppingLists(items) {
  const sorted = [...items].sort(compareArticles);
  const unstruck = sorted.filter((item) => item.lista === 'por_comprar' && !item.tachado);
  const struck = sorted.filter((item) => item.lista === 'por_comprar' && item.tachado);
  const saved = sorted.filter((item) => item.lista === 'guardados');
  return {
    pending: [...unstruck, ...struck],
    saved,
    pendingCount: unstruck.length,
    savedCount: saved.length,
    struckCount: struck.length,
  };
}

// Alguna palabra del nombre empieza por lo escrito, sin mayúsculas ni acentos; lo escrito
// vacío o solo con espacios no coincide con nada (RF-21; 014 Definiciones)
function matchesTyped(name, typed) {
  const key = articleKey(typed);
  return key !== '' && (' ' + articleKey(name)).includes(' ' + key);
}

// Hasta MAX_SUGGESTIONS artículos de Guardados, en orden, con alguna palabra que empieza por
// lo escrito (sin mayúsculas ni acentos); [] si lo escrito queda vacío (RF-21, RF-22)
function suggestions(items, typed) {
  return shoppingLists(items).saved
    .filter((item) => matchesTyped(item.nombre, typed))
    .slice(0, MAX_SUGGESTIONS);
}

// Marca de las sugerencias con ↑/↓ (014 C-11, D-12): index -1 es ninguna; ↓ marca la
// siguiente (sin marcada, la primera; en la última se queda), ↑ la anterior (desde la primera,
// ninguna; sin marcada, nada)
function moveMark(index, count, key) {
  if (count === 0) return -1;
  const current = Math.min(index, count - 1);
  if (key === 'down') return Math.min(current + 1, count - 1);
  return current <= 0 ? -1 : current - 1;
}

// Marca tras recalcular la lista: la misma sugerencia si sigue (por nombre), si no ninguna (014 D-13)
function keptMark(oldList, oldIndex, newList) {
  return oldIndex < 0 ? -1 : newList.indexOf(oldList[oldIndex]);
}

// Sugerencias de una fila de ingrediente (014 Definiciones, C-1 a C-6; plan D-10, D-11): hasta
// MAX_SUGGESTIONS nombres que coinciden con lo escrito, primero los artículos (las dos listas)
// y luego los nombres de comidas que no son equivalentes a ningún artículo, cada grupo en
// orden alfabético. No salen un nombre idéntico a lo escrito (sin los espacios de los extremos)
// ni uno equivalente a otherNames (las demás filas del plato). Las exclusiones van antes del tope.
function ingredientSuggestions({ items, mealNames, typed, otherNames }) {
  const taken = new Set(otherNames.map(articleKey).filter((key) => key !== ''));
  const articleNames = items.map((item) => item.nombre);
  const seen = new Set(articleNames.map(articleKey));
  const fromMeals = [];
  for (const name of mealNames) {
    const key = articleKey(name);
    if (seen.has(key)) continue;
    seen.add(key);
    fromMeals.push(name);
  }
  const byName = (a, b) => ARTICLE_COLLATOR.compare(a, b);
  const exact = typed.trim();
  return [...articleNames.sort(byName), ...fromMeals.sort(byName)]
    .filter((name) => matchesTyped(name, typed) && name !== exact && !taken.has(articleKey(name)))
    .slice(0, MAX_SUGGESTIONS);
}

// Artículo con nombre equivalente (RF-20) que no es excludeId, en cualquiera de las dos
// listas, o null; al editar, el propio artículo no cuenta (RF-19, RF-30, CL-6, RF-45)
function findEquivalent(items, name, excludeId = null) {
  const key = articleKey(name);
  return items.find((item) => item.id !== excludeId && articleKey(item.nombre) === key) ?? null;
}

// Aviso de nombre repetido, con el nombre guardado y según la lista del otro (RF-19, RF-30, RF-45)
function articleExistsMessage(name, list) {
  return list === 'guardados' ? `«${name}» ya está en Guardados.` : `«${name}» ya está en la lista.`;
}

// Confirmación de borrar un artículo (RF-31, RF-43)
function articleDeleteText(name) {
  return `¿Borrar «${name}»?`;
}

// Confirmación de "Terminar compra" con el número de tachados (RF-42)
function finishConfirmText(count) {
  return count === 1
    ? '¿Pasar 1 artículo comprado a Guardados?'
    : `¿Pasar ${count} artículos comprados a Guardados?`;
}

// Resultado de anadir_articulo ({ resultado, nombre }) → { kind, name, list }; name es el nombre
// guardado y list solo se da con 'exists'; cualquier otro valor es 'error' (RF-15, RF-19, RF-20, RF-39, CL-4)
const ADD_KINDS = { anadido: 'added', recuperado: 'recovered', en_lista: 'exists', en_guardados: 'exists' };

function addOutcome(result) {
  const kind = (result && Object.hasOwn(ADD_KINDS, result.resultado)) ? ADD_KINDS[result.resultado] : 'error';
  if (kind === 'error') return { kind, name: null, list: null };
  let list = null;
  if (result.resultado === 'en_lista') list = 'por_comprar';
  if (result.resultado === 'en_guardados') list = 'guardados';
  return { kind, name: result.nombre ?? null, list };
}

const ARTICLE_UNEXPECTED_MESSAGE = 'No se ha podido guardar el artículo. Ha ocurrido un error inesperado. Inténtalo de nuevo.';
const ARTICLE_GONE_MESSAGE = 'Ese artículo ya no existe.'; // CL-2
const ARTICLE_CHANGED_MESSAGE = 'Ese artículo ya ha cambiado.'; // CL-14
const NO_STRUCK_MESSAGE = 'No hay artículos tachados.'; // CL-11

const ARTICLE_ERROR_PREFIXES = {
  load: 'No se ha podido cargar la lista de la compra. ',
  save: 'No se ha podido guardar el artículo. ',
  finish: 'No se ha podido terminar la compra. ',
  delete: 'No se ha podido borrar el artículo. ',
};

// Error de la lista: prefijo de la acción ('load', 'save', 'finish', 'delete') y la causa de las
// comidas; un duplicado (23505) no usa el texto de las comidas (RF-36, RF-45)
function articleErrorMessage(action, error, online) {
  if (error?.code === '23505') return ARTICLE_UNEXPECTED_MESSAGE;
  return ARTICLE_ERROR_PREFIXES[action] + translateError(error, online);
}

// Error al guardar un artículo: un duplicado nombra el equivalente de items (ya recargados) con su
// nombre guardado y su lista; sin equivalente, el error inesperado (RF-45, RF-36)
function articleSaveErrorMessage(error, items, name, excludeId, online) {
  if (error?.code !== '23505') return articleErrorMessage('save', error, online);
  const other = findEquivalent(items, name, excludeId);
  return other ? articleExistsMessage(other.nombre, other.lista) : ARTICLE_UNEXPECTED_MESSAGE;
}

// Pantalla al cargar la página o al entrar: desde el login, siempre Comidas (RF-4); si no, la
// recordada en la pestaña o, sin ella (null), la del navegador (RF-46, CL-20, CL-21). Compra
// solo si lo recordado es 'list': sin nada, bloqueado o con otro valor, Comidas (CL-19, D-21)
function openingScreen({ fromLogin, tabScreen, browserScreen }) {
  if (fromLogin) return 'meals';
  const stored = tabScreen ?? browserScreen;
  return stored === 'list' || stored === 'recipes' ? stored : 'meals'; // 026 C-3
}

// ===== Barra superior y barra lateral (008-barra-menu) =====

// Inicial del círculo del usuario: el primer carácter del email, en mayúscula (RF-4, D-6)
function userInitial(email) {
  if (typeof email !== 'string' || email === '') return '';
  return Array.from(email)[0].toLocaleUpperCase('es');
}

// Estado recordado de la barra lateral: contraída solo si se guardó así; sin nada guardado o
// con el almacenamiento bloqueado (null), expandida (RF-12, CL-5)
function isSidebarCollapsed(stored) {
  return stored === 'collapsed';
}

// Día abreviado de la semana en el pc estrecho: "Mié. 21". Lista fija y no Intl, que da
// "mié" sin punto y cambia según el navegador (RF-15, D-11). De domingo a sábado, como getDay()
const WEEKDAY_ABBR = ['Dom.', 'Lun.', 'Mar.', 'Mié.', 'Jue.', 'Vie.', 'Sáb.'];

function shortWeekDate(date) {
  return WEEKDAY_ABBR[date.getDay()] + ' ' + date.getDate();
}

// ¿Hay que abreviar la semana? Si el nombre completo más ancho, con un espacio y el número de
// dos cifras más ancho, no cabe en la columna (RF-15, D-11). Los anchos, en px, los mide app.js
function needsShortWeekDates(nameWidths, numberWidths, spaceWidth, available) {
  if (nameWidths.length === 0) return false;
  return Math.max(...nameWidths) + spaceWidth + Math.max(...numberWidths) > available;
}

// ===== 009-ingredientes-automaticos: momentos, periodo y suma de cantidades =====

const PERIOD_ORDER_MESSAGE = 'El final del periodo no puede ser anterior al principio.';
const PERIOD_DATES_MESSAGE = 'Elige el día de principio y el de fin del periodo.';
// Tipo de cada unidad de compra: solo se suman las del mismo tipo (RF-5, RF-11); cada unidad
// de recuento es su propio tipo (013 D-7)
const UNIT_KINDS = {
  und: 'count', kg: 'weight', gr: 'weight', l: 'volume', ml: 'volume',
  bote: 'jar', lata: 'can', paquete: 'pack', docena: 'dozen', botella: 'bottle',
};
// Unidad de cada tipo de recuento, y orden de los tipos en el detalle (013 D-7, C-17)
const KIND_UNITS = { count: 'und', jar: 'bote', can: 'lata', pack: 'paquete', dozen: 'docena', bottle: 'botella' };
const KIND_ORDER = ['count', 'jar', 'can', 'pack', 'weight', 'volume', 'dozen', 'bottle'];

// De la comida del sábado (hoy si es sábado; si no, el próximo) a la cena del viernes (RF-2)
function defaultPeriod(today) {
  const saturday = addDays(today, (6 - today.getDay() + 7) % 7);
  return {
    from: { date: toISODate(saturday), type: 'comida' },
    to: { date: toISODate(addDays(saturday, 6)), type: 'cena' },
  };
}

// Orden de dos momentos { date, type }: la fecha como números (un año de 5 cifras no se
// ordena por texto) y, el mismo día, el orden de MEAL_TYPES
function compareMoments(a, b) {
  const da = a.date.split('-').map(Number);
  const db = b.date.split('-').map(Number);
  for (let i = 0; i < 3; i++) {
    if (da[i] !== db[i]) return da[i] - db[i];
  }
  const order = (type) => MEAL_TYPES.findIndex((t) => t.id === type);
  return order(a.type) - order(b.type);
}

// Mensaje del periodo o null si es válido: primero las fechas vacías (RF-30), luego el orden (RF-19)
function periodError(from, to) {
  if (!from.date || !to.date) return PERIOD_DATES_MESSAGE;
  return compareMoments(to, from) < 0 ? PERIOD_ORDER_MESSAGE : null;
}

// ¿Es la última carga pedida? Si no, sus comidas se ignoran (RF-32, D-12)
function isCurrentLoad(load, review) {
  return load.id === review.requestId;
}

// Comidas con su momento entre "Desde" y "Hasta" (los dos incluidos), por orden de momento (RF-3)
function mealsInPeriod(meals, from, to) {
  const momentOf = (meal) => ({ date: meal.fecha, type: meal.tipo });
  return meals
    .filter((meal) => compareMoments(from, momentOf(meal)) <= 0 && compareMoments(momentOf(meal), to) <= 0)
    .sort((a, b) => compareMoments(momentOf(a), momentOf(b)));
}

// Ingrediente de compra: con cantidad y en una unidad de artículo (RF-29; 013 C-14)
function isPurchaseIngredient(ingredient) {
  return ingredient.cantidad !== null && ingredient.cantidad !== undefined
    && ARTICLE_UNITS.includes(ingredient.unidad);
}

// Redondeo a 3 decimales con el exponente en texto, sin restos de coma flotante (D-4)
function roundQuantity(value) {
  return Number(Math.round(Number(value + 'e3')) + 'e-3');
}

// Cantidad en la unidad base del tipo (gr., ml., und.); kg. y l. con el exponente en texto (D-4)
function baseQuantity(cantidad, unidad) {
  return unidad === 'kg' || unidad === 'l' ? Number(Number(cantidad) + 'e3') : Number(cantidad);
}

// Total de un tipo en su unidad: kg. (o l.) si todo venía así o llega a 1000; si no, gr. (o ml.).
// Los de recuento, con roundUp, al entero de arriba tras quitar restos (013 C-15, D-8)
function kindTotal(kind, list, roundUp = false) {
  const total = list.reduce((sum, a) => sum + baseQuantity(a.cantidad, a.unidad), 0);
  if (KIND_UNITS[kind]) {
    const exact = roundQuantity(total);
    return { cantidad: roundUp ? Math.ceil(exact) : exact, unidad: KIND_UNITS[kind] };
  }
  const [big, small] = kind === 'weight' ? ['kg', 'gr'] : ['l', 'ml'];
  if (list.every((a) => a.unidad === big) || total >= 1000) {
    return { cantidad: roundQuantity(Number(total + 'e-3')), unidad: big };
  }
  return { cantidad: roundQuantity(total), unidad: small };
}

// Suma de cantidades de compra: un tipo → { cantidad, unidad }; varios → detail
// "2 und. + 1 lata + 160 gr." en el orden de KIND_ORDER (RF-5, RF-11, RF-15; 013 C-17).
// roundUp: solo las líneas de la revisión; "Sumar" suma sin volver a redondear (013 D-8)
function combineAmounts(amounts, { roundUp = false } = {}) {
  const totals = KIND_ORDER
    .map((kind) => [kind, amounts.filter((a) => UNIT_KINDS[a.unidad] === kind)])
    .filter(([, list]) => list.length > 0)
    .map(([kind, list]) => kindTotal(kind, list, roundUp));
  if (totals.length === 1) return { ...totals[0], detail: null };
  return {
    cantidad: null,
    unidad: null,
    detail: totals.map((t) => formatQuantity(t.cantidad, t.unidad)).join(' + '),
  };
}

// ===== 009-ingredientes-automaticos: líneas de la revisión y opciones =====

// Línea de la revisión por cada grupo de ingredientes de compra con nombre equivalente:
// { key, nombre, cantidad, unidad, detail, status, article, tooLong }. Nombre del artículo
// equivalente o del primer ingrediente (momento, plato, ingrediente); nuevas y en Guardados
// en orden alfabético y después las ya en la lista (RF-5, RF-6, RF-7, RF-29, CL-3, CL-4)
function periodLines(meals, from, to, items) {
  const groups = new Map();
  for (const meal of mealsInPeriod(meals, from, to)) {
    for (const dish of meal.platos ?? []) {
      for (const ingredient of dish.ingredientes ?? []) {
        if (!isPurchaseIngredient(ingredient)) continue;
        const key = articleKey(ingredient.nombre);
        if (!groups.has(key)) groups.set(key, { name: cleanIngredientName(ingredient.nombre), amounts: [] });
        groups.get(key).amounts.push(ingredient);
      }
    }
  }
  const lines = [...groups].map(([key, group]) => {
    const article = findEquivalent(items, group.name);
    const nombre = article ? article.nombre : group.name;
    const status = !article ? 'new' : article.lista === 'guardados' ? 'saved' : 'listed';
    return { key, nombre, ...combineAmounts(group.amounts, { roundUp: true }), status, article, tooLong: nombre.length > MAX_ARTICLE_NAME };
  });
  const listed = (line) => line.status === 'listed';
  return [
    ...lines.filter((line) => !listed(line)).sort(compareArticles),
    ...lines.filter(listed).sort(compareArticles),
  ];
}

// Textos de una línea ya en la lista: "Ya en la lista: 2 und.", "Dejar 2 und.", "Sumar: 8 und."
// (null si no se puede sumar) y "Cambiar a 6 und." (null si la línea no tiene cantidad);
// null si la línea no está en la lista (RF-10, RF-11, RF-28)
function lineOptions(line) {
  if (line.status !== 'listed') return null;
  const article = line.article;
  const hasArticleAmount = article.cantidad !== null && article.cantidad !== undefined && UNIT_KINDS[article.unidad];
  const hasLineAmount = line.cantidad !== null;
  const current = hasArticleAmount ? formatQuantity(article.cantidad, article.unidad) : '';
  let sum = null;
  if (hasArticleAmount && hasLineAmount) {
    const total = combineAmounts([article, line]);
    if (!total.detail) sum = `Sumar: ${formatQuantity(total.cantidad, total.unidad)}`;
  }
  return {
    listed: current ? `Ya en la lista: ${current}` : 'Ya en la lista',
    keep: current ? `Dejar ${current}` : 'Dejar',
    sum,
    change: hasLineAmount ? `Cambiar a ${formatQuantity(line.cantidad, line.unidad)}` : null,
  };
}

// ===== 021-cantidad-campo-rapido: ventana "ya está en la lista" del campo rápido =====

// Texto y botones al añadir con cantidad un artículo ya en Por comprar: text con la cantidad de
// la lista; sum ("Sumar: 2 l.", solo si se pueden sumar, como en la revisión: 013 D-8) y change
// ("Cambiar a 2 l.", solo si se ve distinta de la de la lista), con la cantidad que guardan o null
function existingArticleChoice(article, written) {
  const hasArticleAmount = article.cantidad !== null && article.cantidad !== undefined && UNIT_KINDS[article.unidad];
  const current = formatQuantity(article.cantidad, article.unidad);
  const typed = formatQuantity(written.cantidad, written.unidad);
  let sum = null;
  if (hasArticleAmount) {
    const total = combineAmounts([article, written]);
    if (!total.detail) {
      sum = { label: `Sumar: ${formatQuantity(total.cantidad, total.unidad)}`, cantidad: total.cantidad, unidad: total.unidad };
    }
  }
  const change = typed === current ? null
    : { label: `Cambiar a ${typed}`, cantidad: written.cantidad, unidad: written.unidad };
  return {
    text: current ? `«${article.nombre}» ya está en la lista: ${current}` : `«${article.nombre}» ya está en la lista.`,
    sum,
    change,
  };
}

// ===== 009-ingredientes-automaticos: elecciones, lo que se ve y cambios a enviar =====

const NO_INGREDIENTS_MESSAGE = 'No hay ingredientes que comprar en las comidas de este periodo.';
const LINE_TOO_LONG_MESSAGE = 'Nombre demasiado largo para la lista (más de 200 caracteres).';
const SAVED_LINE_TEXT = 'En Guardados';
const ADD_RETRIES = 3; // intentos de "Añadir (n)" si la otra persona cambia la lista (D-2)

// Elección de una línea al abrir: marcada si es nueva o en Guardados (salvo nombre demasiado
// largo) y "Dejar" si ya está en la lista (RF-8, RF-10, CL-4)
function openingChoice(line) {
  if (line.status === 'listed') return 'keep';
  return line.tooLong ? 'off' : 'on';
}

// Elecciones de las líneas nuevas a partir de las anteriores, por key; typed: lo escrito en
// las mezcladas, que decide si se siguen ofreciendo Sumar y Cambiar a (RF-23, D-9, D-11; 017 C-10)
function mergeChoices(previous, previousLines, lines, typed = new Map()) {
  const choices = new Map();
  for (const line of typedLines(lines, typed)) {
    const before = previousLines.find((l) => l.key === line.key);
    const choice = before ? previous.get(line.key) : undefined;
    let next = openingChoice(line);
    if (before && choice && before.status === line.status) {
      // Mismo estado: se conserva, salvo Sumar o Cambiar a que ya no se ofrecen (RF-11, RF-28)
      const options = lineOptions(line);
      const gone = (choice === 'sum' && !options.sum) || (choice === 'change' && !options.change);
      next = gone ? 'keep' : choice;
    } else if (before && choice && before.status === 'listed') {
      // De "Ya en la lista" a Guardados o nueva: Sumar o Cambiar a → marcada; Dejar → desmarcada
      next = choice === 'keep' ? 'off' : 'on';
    }
    choices.set(line.key, next);
  }
  return choices;
}

// ¿Enseña la revisión líneas? No con periodo no válido, error de carga, "Cargando…" ni
// periodo sin ingredientes (RF-19, RF-20, RF-21, RF-30, RF-31, D-11)
function linesInView(review) {
  return !periodError(review.from, review.to) && !review.loadError && !review.loading && !review.noIngredients;
}

// Líneas, elecciones, noIngredients, lo escrito (typed) y sus errores (typedErrorKeys) tras
// recalcular: nada cambia mientras se añade ni sin líneas a la vista; un periodo sin
// ingredientes no pierde lo elegido; lo escrito (y su error) sigue solo si estaba tocado y lo
// sigue estando; si no, el campo pasa al relleno de lo nuevo (RF-17, RF-20, RF-23, D-11;
// 017 C-10, D-1; 024 C-7 a C-9, C-11, D-2, D-3)
function recalcReview(review, newLines) {
  const { lines, choices, noIngredients } = review;
  const typed = review.typed ?? new Map();
  const typedErrorKeys = review.typedErrorKeys ?? [];
  if (review.saving || periodError(review.from, review.to) || review.loadError || review.loading) {
    return { lines, choices, noIngredients, typed, typedErrorKeys };
  }
  if (newLines.length === 0) return { lines, choices, noIngredients: true, typed, typedErrorKeys };
  const keeps = ([key, entry]) => {
    const line = newLines.find((l) => l.key === key);
    const before = lines.find((l) => l.key === key);
    return Boolean(line) && hasAmountField(line) && isTouched(line, entry) && (!before || isTouched(before, entry));
  };
  const newTyped = new Map([...typed].filter(keeps));
  return {
    lines: newLines,
    choices: mergeChoices(choices, lines, newLines, newTyped),
    noIngredients: false,
    typed: newTyped,
    typedErrorKeys: typedErrorKeys.filter((key) => newTyped.has(key)),
  };
}

// "Añadir (n)": marcadas (sin nombre demasiado largo) más las de Sumar o Cambiar a (RF-9, RF-12, CL-4)
function addCount(lines, choices) {
  return lines.filter((line) => countsForAdd(line, choices.get(line.key))).length;
}

function countsForAdd(line, choice) {
  return (choice === 'on' && !line.tooLong) || choice === 'sum' || choice === 'change';
}

function addButtonText(count) {
  return `Añadir (${count})`;
}

// Lo que se ve: mode 'period', 'error', 'loading', 'empty' o 'lines', su mensaje, las líneas,
// el número de "Añadir (n)" y qué está desactivado (RF-12, RF-17, RF-19 a RF-22, RF-30, RF-31)
function reviewView(review) {
  const saving = Boolean(review.saving);
  const blocked = (mode, message) => ({
    mode, message, lines: [], count: 0, addDisabled: true, controlsDisabled: saving,
  });
  const period = periodError(review.from, review.to);
  if (period) return blocked('period', period);
  if (review.loadError) return blocked('error', review.loadError);
  if (review.loading) return blocked('loading', null);
  if (review.noIngredients) return blocked('empty', NO_INGREDIENTS_MESSAGE);
  const count = addCount(review.lines, review.choices);
  return {
    mode: 'lines',
    message: review.saveError || null,
    lines: review.lines,
    count,
    addDisabled: count === 0 || saving || Boolean(review.offline), // sin red (009 CL-8)
    controlsDisabled: saving,
  };
}

// Cambios para anadir_ingredientes, decididos con los artículos actuales (D-2, CL-6):
// nuevo → anadir; en Guardados → recuperar con la cantidad de la línea o la guardada;
// en Por comprar → solo Sumar o Cambiar a que se sigan ofreciendo (RF-13 a RF-16, RF-26, CL-4)
function addChanges(lines, choices, items) {
  const changes = [];
  for (const line of lines) {
    const choice = choices.get(line.key);
    if (!countsForAdd(line, choice)) continue;
    const article = findEquivalent(items, line.nombre);
    if (!article) {
      changes.push({ accion: 'anadir', nombre: line.nombre, cantidad: line.cantidad, unidad: line.unidad });
      continue;
    }
    const change = (cantidad, unidad) => ({
      accion: 'cambiar',
      id: article.id,
      antes: { lista: article.lista, cantidad: article.cantidad, unidad: article.unidad },
      cantidad,
      unidad,
    });
    if (article.lista === 'guardados') {
      const own = line.cantidad !== null;
      changes.push(change(own ? line.cantidad : article.cantidad, own ? line.unidad : article.unidad));
      continue;
    }
    if (choice === 'on') continue; // ya en Por comprar: como "Dejar"
    const options = lineOptions({ ...line, status: 'listed', article });
    if (choice === 'sum' && options.sum) {
      const total = combineAmounts([article, line]);
      changes.push(change(total.cantidad, total.unidad));
    } else if (choice === 'change' && options.change) {
      changes.push(change(line.cantidad, line.unidad));
    }
  }
  return changes;
}

// ===== 017-cantidad-mezclada: cantidad escrita en las líneas con unidades mezcladas =====

// Lo escrito ({ text, unit }, o nada) comprobado como en "Añadir artículo" (D-2); original: la
// calculada de la línea, que se usa tal cual si su texto no cambia (024 D-1)
function typedAmount(entry, original = null) {
  return checkAmount(entry?.text ?? '', original, entry?.unit ?? '', ARTICLE_UNITS);
}

// ===== 024-cantidad-editable: el campo "Comprar" en todas las líneas =====

// ¿Lleva la línea el campo "Comprar"? Todas, salvo las de nombre que no cabe en la lista (C-1)
function hasAmountField(line) {
  return !line.tooLong;
}

// Campo al abrir para lo que piden las comidas: la calculada ("750" y "gr."); vacío si mezcla (C-1, D-1)
function amountFill(line) {
  if (line.cantidad === null || line.cantidad === undefined) return { text: '', unit: '' };
  return { text: amountFieldText(line.cantidad), unit: line.unidad };
}

// Lo que piden las comidas en una línea: la calculada ("750 gr.") o el detalle si mezcla (024 Definiciones)
function demandOf(line) {
  return { text: line.detail ?? formatQuantity(line.cantidad, line.unidad), mixed: Boolean(line.detail) };
}

// Lo escrito en el campo, con lo que pedían las comidas al escribirlo (D-2)
function typedEntry(line, text, unit) {
  return { text, unit, asked: demandOf(line) };
}

// ¿Distinto de lo que sale al abrir para lo que piden ahora? Vacío en una de una sola unidad,
// también (024 Definiciones)
function isTouched(line, entry) {
  if (!entry) return false;
  const fill = amountFill(line);
  return (entry.text ?? '').trim() !== fill.text || (entry.unit ?? '') !== fill.unit;
}

// "Las comidas ahora piden 900 gr." si lo escrito está tocado y lo que piden cambió desde que se
// escribió; null entre dos mezclas, sin cambios o sin campo (C-8, C-9)
function amountNotice(line, entry) {
  if (!hasAmountField(line) || !entry?.asked || !isTouched(line, entry)) return null;
  const now = demandOf(line);
  if (now.text === entry.asked.text || (now.mixed && entry.asked.mixed)) return null;
  return `Las comidas ahora piden ${now.text}`;
}

// Líneas con la cantidad que usan: lo escrito o, sin nada escrito, el relleno; sin tocar, la
// calculada exacta; vacío o no válido → sin cantidad (017 C-2 a C-5, D-3; 024 C-2 a C-4, D-1)
function typedLines(lines, typed) {
  return lines.map((line) => {
    if (!hasAmountField(line)) return line;
    const amount = typedAmount(typed.get(line.key) ?? amountFill(line), line.cantidad);
    if (amount.invalid.length || amount.cantidad === null) return { ...line, cantidad: null, unidad: null };
    return { ...line, cantidad: amount.cantidad, unidad: amount.unidad };
  });
}

// Keys de las líneas marcadas (nuevas o de Guardados) con lo escrito a medias o no válido,
// en el orden de las líneas; las desmarcadas y las ya en la lista no cuentan (C-7, C-8)
function typedErrors(lines, choices, typed) {
  return lines
    .filter((line) => hasAmountField(line) && line.status !== 'listed' && choices.get(line.key) === 'on')
    .filter((line) => typedAmount(typed.get(line.key) ?? amountFill(line), line.cantidad).invalid.length > 0)
    .map((line) => line.key);
}

// Elección tras cambiar lo escrito: en una nueva o de Guardados, escribir algo la marca (C-6);
// en una ya en la lista, "Sumar" o "Cambiar a" que dejan de ofrecerse → "Dejar" (C-5)
function choiceAfterTyping(line, choice, entry) {
  if (line.status !== 'listed') {
    const written = Boolean(entry?.text?.trim() || entry?.unit);
    return choice === 'off' && written ? 'on' : choice;
  }
  if (choice !== 'sum' && choice !== 'change') return choice;
  const [typedLine] = typedLines([line], new Map([[line.key, entry]]));
  const options = lineOptions(typedLine);
  return (choice === 'sum' ? options.sum : options.change) ? choice : 'keep';
}

// Error de la revisión: action 'load' (comidas del periodo) o 'add' (Añadir), con la causa;
// un 23505 no habla de comidas (RF-21, RF-22)
function ingredientsErrorMessage(action, error, online) {
  const prefix = action === 'load'
    ? 'No se han podido cargar las comidas del periodo. '
    : 'No se han podido añadir los ingredientes. ';
  const cause = error?.code === '23505' && !isNetworkError(error, online)
    ? 'Ha ocurrido un error inesperado. Inténtalo de nuevo.'
    : translateError(error, online);
  return prefix + cause;
}

// ===== Plazo de conexión (010-instalacion-webapp) =====

// Espera máxima a Supabase (000-base RF-2) y a la versión publicada (CL-1): la comparten
// app.js y sw.js (D-5)
const CONNECTION_TIMEOUT = 8000;

// ===== Archivos de una versión (010-instalacion-webapp) =====

// Archivos que forman una versión de la app, relativos a su carpeta; './' es la página.
// Sin sw.js: lo gestiona el navegador (RF-10, RF-11, RNF-1)
const APP_FILES = [
  './', './styles.css', './supabase.js', './logic.js', './app.js', './manifest.json',
  './favicon.png', './icon-192.png', './icon-512.png', './icon-maskable.png',
  './logo-acceso.svg', './logo-barra-pc.svg', './logo-barra-movil.svg', // 019 C-5
];

// ===== Versiones de los archivos (010-instalacion-webapp) =====

// Versión de un archivo: prefijo del ETag de Pages ("<hora del despliegue>-<tamaño>",
// en hex, con W/ si va comprimido); null sin ETag o con otra forma (D-3, RF-10)
function etagVersion(etag) {
  const match = /^(?:W\/)?"([0-9a-f]+)-[0-9a-f]+"$/i.exec(etag || '');
  return match ? match[1] : null;
}

// Dos horas de despliegue separadas como mucho estos segundos son la misma versión:
// Pages no siempre pone la misma hora a todos los archivos (D-13, CL-10)
const SAME_VERSION_SECONDS = 10;

// Segundos entre las horas de dos versiones (el hex del prefijo del ETag)
function versionGap(a, b) {
  return Math.abs(parseInt(a, 16) - parseInt(b, 16));
}

// ¿Son todos los archivos de la misma versión? Sí si sus horas se separan 10 s como mucho,
// con id la más baja; ninguno con versión (servidor local) también cuenta como entera,
// sin id; cualquier mezcla, no (RF-10, CL-2, CL-10)
function commonVersion(etags) {
  const ids = etags.map(etagVersion);
  if (ids.every((id) => id === null)) return { whole: true, id: null };
  if (ids.some((id) => id === null)) return { whole: false, id: null };
  const sorted = [...ids].sort((a, b) => parseInt(a, 16) - parseInt(b, 16));
  const lowest = sorted[0];
  const whole = versionGap(lowest, sorted[sorted.length - 1]) <= SAME_VERSION_SECONDS;
  return whole ? { whole, id: lowest } : { whole: false, id: null };
}

// La versión guardada es la publicada solo si las dos tienen id y se separan
// 10 s como mucho (RF-9, CL-10)
function isSavedCurrent(savedId, publishedId) {
  return savedId != null && publishedId != null
    && versionGap(savedId, publishedId) <= SAME_VERSION_SECONDS;
}

// Archivos de la app que le faltan a una versión guardada, en el orden de la app; los
// guardados de más (un archivo que la versión quita, la marca) no cuentan (020 C-5, C-6, D-3)
function missingFiles(savedUrls, appUrls) {
  const saved = new Set(savedUrls);
  return appUrls.filter((url) => !saved.has(url));
}

// ¿Es una navegación a la página de la app? La carpeta de scope o su index.html, del mismo
// origen y con cualquier ?… o #… (enlace de recuperación); nada más (RF-9, RF-15, CL-8)
function isAppPage(url, scope) {
  const page = new URL(url);
  const base = new URL(scope);
  return page.origin === base.origin &&
    (page.pathname === base.pathname || page.pathname === base.pathname + 'index.html');
}

// ===== 011-sin-conexion: copia guardada para ver sin red =====

// Clave de localStorage y versión del formato de la copia (D-1)
const COPY_KEY = 'offline-copy';
const COPY_FORMAT = 1;

// Intervalo guardado: del lunes de 4 semanas antes de la de hoy al domingo de 2 semanas
// después, 7 semanas enteras (RF-1)
function copyRange(today) {
  const monday = weekStart(today);
  return { from: addDays(monday, -28), to: addDays(monday, 20) };
}

// Copia lista para guardar: fechas en 'aaaa-mm-dd' y savedAt en milisegundos (RF-2); con
// mealNames, los nombres de comidas para sugerir, y con recipes y profiles, las recetas y los
// perfiles, y con recipeCounts, los contadores de recetas: campos opcionales del mismo formato
// (014 D-9; 026 D-9; 032 D-3)
function buildCopy({ savedAt, from, to, meals, articles, mealNames, recipes, profiles, recipeCounts }) {
  const copy = { format: COPY_FORMAT, savedAt, from: toISODate(from), to: toISODate(to), meals, articles };
  const optional = { mealNames, recipes, profiles, recipeCounts };
  Object.keys(optional).forEach((key) => {
    if (optional[key] !== undefined) copy[key] = optional[key];
  });
  return copy;
}

// Nombres de comidas de la respuesta de nombres_ingredientes: un array de textos, sin los
// vacíos; null si no tiene esa forma (entonces se quedan los anteriores, 014 C-21, D-7)
function cleanMealNames(value) {
  if (!Array.isArray(value) || !value.every((name) => typeof name === 'string')) return null;
  return value.filter((name) => name.trim() !== '');
}

// Nombres de comidas de una copia; [] si no hay copia o es de una versión anterior o el campo
// está mal (014 C-20, D-9)
function copyMealNames(copy) {
  return cleanMealNames(copy?.mealNames) ?? [];
}

// Texto guardado → copia, o null si falta o no se sabe leer: cuenta como sin copia (CL-2)
function parseCopy(text) {
  if (!text) return null;
  let copy;
  try {
    copy = JSON.parse(text);
  } catch {
    return null;
  }
  const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const valid = copy !== null && typeof copy === 'object' && copy.format === COPY_FORMAT &&
    Number.isFinite(copy.savedAt) && isDate(copy.from) && isDate(copy.to) &&
    Array.isArray(copy.meals) && Array.isArray(copy.articles);
  return valid ? copy : null;
}

// ¿Queda el día ('aaaa-mm-dd') fuera del intervalo de la copia? (RF-15)
function isOutsideCopy(isoDate, copy) {
  return isoDate < copy.from || isoDate > copy.to;
}

// ¿Algún día del periodo visible (fechas from…to) queda fuera de la copia? El intervalo no
// tiene huecos, así que basta mirar los extremos (RF-15)
function hasCopyGap(from, to, copy) {
  return isOutsideCopy(toISODate(from), copy) || isOutsideCopy(toISODate(to), copy);
}

// Tablas fijas del aviso del modo copia: Intl no da "oct." ni "sept." igual en todos (D-8)
const WEEKDAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTH_ABBR = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'];

// Aviso del modo copia con la fecha y hora locales de la copia; el año, solo si no es el de
// hoy (RF-5)
function copyNoticeText(savedAt, today) {
  const saved = new Date(savedAt);
  const year = saved.getFullYear() === today.getFullYear() ? '' : ` de ${saved.getFullYear()}`;
  const time = `${String(saved.getHours()).padStart(2, '0')}:${String(saved.getMinutes()).padStart(2, '0')}`;
  return `Sin conexión. Mostrando lo guardado el ${WEEKDAY_NAMES[saved.getDay()]} ${saved.getDate()} ` +
    `de ${MONTH_ABBR[saved.getMonth()]}${year} a las ${time}.`;
}

// Clave de localStorage con que supabase-js 2.117.2 guarda la sesión (D-4)
function authStorageKey(url) {
  return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
}

// Email de la sesión guardada por supabase-js, o null si no hay sesión que se pueda
// renovar; no mira si el token ha caducado (RF-4, D-4)
function storedSessionEmail(text) {
  if (!text) return null;
  let session;
  try {
    session = JSON.parse(text);
  } catch {
    return null;
  }
  if (!session || typeof session !== 'object') return null;
  const email = session.user?.email;
  const valid = typeof session.refresh_token === 'string' && session.refresh_token !== '' &&
    typeof email === 'string' && email !== '';
  return valid ? email : null;
}

// ¿Se abre en modo copia? Solo sin respuesta del servidor, con sesión y copia guardadas, sin
// enlace de acceso en la dirección y sin cambio de contraseña a medias (RF-4, RF-14, D-4)
function opensInCopy({ status, hasSession, hasCopy, link, pending }) {
  return status === null && Boolean(hasSession) && Boolean(hasCopy) && link === 'none' && !pending;
}

// ===== Reintento en modo copia (011-sin-conexion) =====

// Resultado de un reintento; meals y list son { error, timedOut } de cada carga (online:
// navigator.onLine). Sin respuesta de alguna, 'noResponse'; sesión cerrada, 'sessionGone';
// si no, el error de carga de hoy: el de las comidas o, si solo falla la lista, el suyo
// (RF-12, RF-13, CL-4, CL-7)
function retryOutcome(meals, list, online) {
  const noAnswer = (load) => load.timedOut || (Boolean(load.error) && isNetworkError(load.error, online));
  if (noAnswer(meals) || noAnswer(list)) return { kind: 'noResponse' };
  if (isSessionGone(meals.error) || isSessionGone(list.error)) return { kind: 'sessionGone' };
  if (meals.error) {
    return { kind: 'error', message: 'No se han podido cargar las comidas. ' + translateError(meals.error, online), notice: 'load' };
  }
  if (list.error) return { kind: 'error', message: articleErrorMessage('load', list.error, online), notice: 'listLoad' };
  return { kind: 'ok' };
}

// ===== Cierre de sesión sin red (011-sin-conexion) =====

// Resultado de "Cerrar sesión" (timedOut: pasaron los 8 s). Sin error y a tiempo, 'done';
// plazo vencido o cualquier error (de red o de Supabase), 'local': cierre en este dispositivo (D-12)
function logOutOutcome({ error, timedOut }) {
  return timedOut || error ? 'local' : 'done';
}

// ===== 012-tachar-sin-red: cola de tachados sin red =====

// Clave de localStorage y versión del formato de la cola (D-1). Un cambio en cola es
// { id, name, from, value }: tachado al tocarlo la primera vez y tachado querido
const STRIKE_QUEUE_KEY = 'strike-queue';
const STRIKE_QUEUE_FORMAT = 1;

// Cola lista para guardar (RF-7)
function buildStrikeQueue(changes) {
  return { format: STRIKE_QUEUE_FORMAT, changes };
}

// ¿Es un cambio en cola bien formado? (RF-7)
function isQueuedStrike(change) {
  return change !== null && typeof change === 'object' && typeof change.id === 'string' &&
    typeof change.name === 'string' && typeof change.from === 'boolean' &&
    typeof change.value === 'boolean' && change.from !== change.value;
}

// Texto guardado → lista de cambios; [] si falta o no se sabe leer. Sin repetidos por id:
// se queda el primero (RF-7, CL-3)
function parseStrikeQueue(text) {
  if (!text) return [];
  let queue;
  try {
    queue = JSON.parse(text);
  } catch {
    return [];
  }
  if (queue === null || typeof queue !== 'object' || queue.format !== STRIKE_QUEUE_FORMAT ||
    !Array.isArray(queue.changes) || !queue.changes.every(isQueuedStrike)) return [];
  const seen = new Set();
  return queue.changes.filter((change) => !seen.has(change.id) && seen.add(change.id));
}

// Toque en la casilla de un artículo: un solo cambio por artículo, en el puesto del primer
// toque; si vuelve a como estaba, sale de la cola; si no tenía, entra al final (RF-1, RF-6, D-12)
function toggleQueuedStrike(changes, item, value) {
  const current = changes.find((change) => change.id === item.id);
  if (!current) return [...changes, { id: item.id, name: item.nombre, from: item.tachado, value }];
  if (value === current.from) return changes.filter((change) => change.id !== item.id);
  return changes.map((change) => (change.id === item.id ? { ...change, value } : change));
}

// La cola sin el cambio de ese artículo (RF-19)
function removeQueuedStrike(changes, id) {
  return changes.filter((change) => change.id !== id);
}

// Lista que se ve: el tachado querido en los artículos de Por comprar con cambio en cola, y
// sus ids en unsent; si el artículo falta o está en Guardados, ni se aplica ni se marca (RF-3, RF-7)
function applyStrikeQueue(items, changes) {
  const wanted = new Map(changes.map((change) => [change.id, change.value]));
  const unsent = new Set();
  const shown = items.map((item) => {
    if (item.lista !== 'por_comprar' || !wanted.has(item.id)) return item;
    unsent.add(item.id);
    return { ...item, tachado: wanted.get(item.id) };
  });
  return { items: shown, unsent };
}

// Aviso del modo copia con "<n> cambios sin enviar." al final; sin cambios, igual (RF-4)
function withUnsentCount(notice, n) {
  if (n === 0) return notice;
  return notice + (n === 1 ? ' 1 cambio sin enviar.' : ` ${n} cambios sin enviar.`);
}

// Aviso de los cambios no aplicados, con los nombres en el orden de la cola (RF-12)
function conflictNoticeText(names) {
  const start = names.length === 1 ? 'No se ha aplicado 1 cambio' : `No se han aplicado ${names.length} cambios`;
  return `${start} porque el artículo cambió mientras estabas sin conexión: ${names.join(', ')}.`;
}

// Qué hacer con un cambio en cola al enviarlo, según la fila de la base de datos
// ({ lista, tachado } o null): 'apply' si sigue como se vio (también con otro nombre o
// cantidad, o devuelto a Por comprar); 'done' si ya tiene el valor querido; 'conflict' si
// falta o está en Guardados (RF-10, RF-11, RF-13, CL-1, CL-4)
function queuedStrikeOutcome(change, row) {
  if (!row || row.lista !== 'por_comprar') return 'conflict';
  return row.tachado === change.value ? 'done' : 'apply';
}

// ¿Sigue en la cola el mismo cambio (id, from y value)? Se mira antes de cada envío (D-9)
function isStillQueued(changes, change) {
  return changes.some((queued) => queued.id === change.id && queued.from === change.from &&
    queued.value === change.value);
}

// Cola que queda tras un envío (stored: releída al acabar; settled: [{ change, result }]).
// Un conflicto sale siempre; lo aplicado o ya hecho sale si sigue igual; si se tocó durante
// el envío y volvió a su from, entra al final el cambio inverso; lo demás sigue (D-9, D-12)
function settleStrikeQueue(stored, settled) {
  let queue = stored;
  const inverses = [];
  for (const { change, result } of settled) {
    const current = queue.find((queued) => queued.id === change.id);
    if (result === 'conflict' || (current && current.value === change.value)) {
      queue = queue.filter((queued) => queued.id !== change.id);
    } else if (!current) {
      inverses.push({ id: change.id, name: change.name, from: change.value, value: change.from });
    }
  }
  return [...queue, ...inverses];
}

// Clasifica una respuesta del envío de la cola, también la de getUser (result: forma de
// timedQuery; online: reachable(result)): null si salió bien; 'noResponse' sin respuesta en
// plazo o error de red; 'sessionGone' con la sesión no válida; si no, 'error' (D-5, CL-6, CL-7)
function strikeSendFailure(result, online) {
  if (!result.error) return null;
  if (result.timedOut || isNetworkError(result.error, online)) return 'noResponse';
  if (isSessionGone(result.error) || result.status === 401) return 'sessionGone';
  return 'error';
}

// ¿Arranca el reintento de la cola? (sent: resultado de sendStrikeQueue; pending: cambios
// que quedan) Sí si queda cola, salvo cola vacía o sesión no válida (D-8, RF-16, RF-17)
function needsQueueRetry(sent, pending) {
  return pending > 0 && sent !== 'empty' && sent !== 'sessionGone';
}

// ===== Buscador (023-buscador) =====

const SEARCH_PAGE_SIZE = 20; // resultados de Comidas por página (C-13)
const MAX_SEARCH_LENGTH = 200; // caracteres de lo escrito (C-29, D-13)
const SEARCH_LOADING_TEXT = 'Buscando…'; // C-14, C-34
const SEARCH_NO_ARTICLES_TEXT = 'Ningún artículo coincide.'; // C-11
const SEARCH_NO_MEALS_TEXT = 'Ninguna comida coincide.'; // C-15
const SEARCH_OFFLINE_TEXT = 'Sin red: solo se busca en las semanas guardadas'; // C-23
const SEARCH_RECIPE_TEXT = 'En la receta'; // C-12
// Caracteres que siguen una palabra: tras cualquier otro empieza una palabra (D-2, D-3)
const WORD_CHAR = /[0-9a-zñ]/;

// Texto normalizado para buscar, como articleKey (saltos a espacio, sin mayúsculas, sin
// acentos salvo la ñ, espacios repetidos y de los extremos fuera); lo que no es texto ni
// número, vacío (D-3)
function searchKey(text) {
  if (typeof text !== 'string' && typeof text !== 'number') return '';
  return articleKey(String(text));
}

// "Coincide": lo escrito normalizado aparece al principio del texto o tras un carácter que no
// está en [0-9a-zñ]; lo escrito vacío o solo con espacios no coincide con nada. La misma regla
// que buscar_comidas en la base de datos (C-7, C-8, D-3)
function matchesWord(text, typed) {
  const key = searchKey(typed);
  if (key === '') return false;
  const target = searchKey(text);
  for (let at = target.indexOf(key); at !== -1; at = target.indexOf(key, at + 1)) {
    if (at === 0 || !WORD_CHAR.test(target[at - 1])) return true;
  }
  return false;
}

// Artículos que coinciden: Por comprar (tachados al final) y luego Guardados, en el orden de
// las listas (C-10)
function shoppingResults(items, typed) {
  if (searchKey(typed) === '') return [];
  const { pending, saved } = shoppingLists(items);
  return [...pending, ...saved].filter((item) => matchesWord(item.nombre, typed));
}

// Fecha de un resultado: "mié. 18 nov. 2026" (D-17)
function searchMealDate(isoDate) {
  const date = fromISODate(isoDate);
  return `${WEEKDAY_ABBR[date.getDay()].toLowerCase()} ${date.getDate()} ` +
    `${MONTH_ABBR[date.getMonth()]} ${date.getFullYear()}`;
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// Ingredientes objeto de un plato (los demás no cuentan, como en buscar_comidas, D-2)
function dishIngredients(dish) {
  return Array.isArray(dish.ingredientes) ? dish.ingredientes.filter(isObject) : [];
}

// Resultado de una comida, o null si no coincide (C-12, D-4): los nombres de los platos que
// coinciden por cualquier motivo, la fecha con el tipo y el motivo (null si coincide un nombre;
// si no, el primer ingrediente que coincide, del primer plato y luego del segundo; si no,
// "En la receta")
function mealResult(meal, typed) {
  if (searchKey(typed) === '' || !Array.isArray(meal.platos)) return null;
  const dishes = meal.platos.filter(isObject).map((dish) => {
    const ingredient = dishIngredients(dish).find((item) => matchesWord(item.nombre, typed));
    const byName = matchesWord(dish.nombre, typed);
    return { dish, byName, ingredient, matches: byName || !!ingredient || matchesWord(dish.receta, typed) };
  }).filter((entry) => entry.matches);
  if (dishes.length === 0) return null;
  const ingredient = dishes.find((entry) => entry.ingredient)?.ingredient;
  let reason = SEARCH_RECIPE_TEXT;
  if (dishes.some((entry) => entry.byName)) reason = null;
  else if (ingredient) reason = 'Ingrediente: ' + formatIngredient(ingredient);
  const type = MEAL_TYPES.find((item) => item.id === meal.tipo);
  return {
    id: meal.id, fecha: meal.fecha, tipo: meal.tipo,
    names: dishes.map((entry) => String(entry.dish.nombre ?? '')).join(' · '),
    dateLine: `${searchMealDate(meal.fecha)} · ${type ? type.name : meal.tipo}`,
    reason,
  };
}

// Día de una fecha 'aaaa-mm-dd' contado en UTC: días enteros aunque cambie la hora
function isoDayNumber(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
}

const MEAL_TYPE_ORDER = MEAL_TYPES.map((type) => type.id);

// Orden "más cercana a hoy" (today: 'aaaa-mm-dd'): distancia en días, luego hoy y futuras
// antes que pasadas, luego desayuno, comida, cena, luego id; como buscar_comidas (C-12, D-2)
function compareNearToday(a, b, today) {
  const now = isoDayNumber(today);
  const dayA = isoDayNumber(a.fecha);
  const dayB = isoDayNumber(b.fecha);
  return Math.abs(dayA - now) - Math.abs(dayB - now) ||
    Number(dayA < now) - Number(dayB < now) ||
    MEAL_TYPE_ORDER.indexOf(a.tipo) - MEAL_TYPE_ORDER.indexOf(b.tipo) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

// Comidas de la copia que coinciden, ordenadas, hasta "limit" resultados, y si quedan más
// ("Ver más") (C-13, C-23, D-11)
function localMealResults(meals, typed, today, limit = SEARCH_PAGE_SIZE) {
  if (searchKey(typed) === '') return { results: [], more: false };
  const sorted = [...meals].sort((a, b) => compareNearToday(a, b, today))
    .map((meal) => mealResult(meal, typed)).filter(Boolean);
  return { results: sorted.slice(0, limit), more: sorted.length > limit };
}

// Error de la búsqueda de Comidas (C-26, D-17)
function searchErrorMessage(error, online) {
  return 'No se han podido buscar las comidas. ' + translateError(error, online);
}

// ===== Arrastrar comidas (025-arrastrar-comidas) =====
// Casilla: { date: 'aaaa-mm-dd', type: 'desayuno' | 'comida' | 'cena' }

const LONG_PRESS_MS = 500; // dedo: mantener pulsado para levantar (C-1, D-7)
const TOUCH_SLOP_PX = 10; // dedo: si se mueve más antes de levantar, el navegador desplaza (C-4)
const MOUSE_DRAG_PX = 5; // ratón: se levanta al pasar de esta distancia (C-2)
const DRAG_VIBRATE_MS = 30; // vibración al levantar (C-1)
const EDGE_SCROLL_BAND_PX = 60; // franja junto a cada borde de la zona visible (C-12, D-7)
const EDGE_SCROLL_MIN_SPEED = 120; // px/s al entrar en la franja
const EDGE_SCROLL_MAX_SPEED = 1080; // px/s en el borde o pasado
const EDGE_SCROLL_MAX_FRAME_MS = 100; // un fotograma muy lento no da un salto grande
const MOVE_CHANGED_MESSAGE = 'La otra persona ha cambiado estas comidas; revisa la semana.';
const MOVE_UNCONFIRMED_MESSAGE = 'No se ha podido confirmar el movimiento; revisa la semana.';

// Grupo de una comida: el desayuno va aparte; comida y cena, juntas (Definiciones)
function mealGroup(type) {
  if (type === 'desayuno') return 'breakfast';
  if (type === 'comida' || type === 'cena') return 'main';
  return null;
}

// true si la comida de la casilla "from" se puede soltar en "to": mismo grupo y otra casilla
// (C-9, C-10, C-16, C-28)
function canDropMeal(from, to) {
  if (!from || !to) return false;
  const group = mealGroup(from.type);
  if (!group || group !== mealGroup(to.type)) return false;
  return !(from.date === to.date && from.type === to.type);
}

// true si el puntero se ha alejado del inicio más de "limit" px (C-2, C-4)
function movesBeyond(start, point, limit) {
  return Math.hypot(point.x - start.x, point.y - start.y) > limit;
}

// px que se desplaza la página en un fotograma de "frameMs" con el puntero en "y", dentro de
// la zona visible del calendario [top, bottom]: negativo hacia arriba, 0 fuera de las franjas;
// más deprisa cuanto más cerca del borde, según el tiempo real (C-12, D-7)
function edgeScrollStep(y, top, bottom, frameMs) {
  if (!(frameMs > 0) || bottom <= top) return 0;
  const toTop = y - top;
  const toBottom = bottom - y;
  const up = toTop < toBottom;
  const distance = Math.max(0, up ? toTop : toBottom);
  if (distance >= EDGE_SCROLL_BAND_PX) return 0;
  const depth = 1 - distance / EDGE_SCROLL_BAND_PX;
  const speed = EDGE_SCROLL_MIN_SPEED + (EDGE_SCROLL_MAX_SPEED - EDGE_SCROLL_MIN_SPEED) * depth;
  const step = speed * Math.min(frameMs, EDGE_SCROLL_MAX_FRAME_MS) / 1000;
  return up ? -step : step;
}

// Parámetros de mover_comidas: la comida levantada y la casilla de destino tal como se
// veían; sin comida en el destino, id y platos nulos (D-1, C-14, C-15)
function moveParams(meal, target, targetMeal) {
  return {
    p_origen_id: meal.id,
    p_origen_fecha: meal.fecha,
    p_origen_tipo: meal.tipo,
    p_origen_platos: meal.platos,
    p_destino_fecha: target.date,
    p_destino_tipo: target.type,
    p_destino_id: targetMeal ? targetMeal.id : null,
    p_destino_platos: targetMeal ? targetMeal.platos : null,
  };
}

// Qué hacer con lo que devuelve mover_comidas (C-14, C-15, C-20)
function moveOutcome(result) {
  if (result === 'movida') return 'moved';
  if (result === 'intercambiada') return 'swapped';
  if (result === 'cambiada') return 'changed';
  return 'error';
}

// Movimiento sin confirmar: sin respuesta en plazo o sin red, la base de datos pudo
// guardarlo o no (C-31); con un error del servidor, seguro que no se guardó (C-21)
function moveUnconfirmed(error, online, timedOut) {
  return Boolean(timedOut) || isNetworkError(error, online);
}

// Aviso de un movimiento que falla: sin confirmar, que no se sabe si se guardó (C-31); con
// un error del servidor, la causa de siempre (C-21)
function moveErrorMessage(error, online, timedOut) {
  if (moveUnconfirmed(error, online, timedOut)) return MOVE_UNCONFIRMED_MESSAGE;
  return 'No se ha podido mover la comida. ' + translateError(error, online);
}

// ===== Biblioteca de recetas (026-biblioteca-recetas) =====

// "Ordenar"; la primera, por defecto (C-11, C-41); 'made' y 'forgotten', de la 032 (D-5);
// 'kcal', de la 037 (D-9)
const RECIPE_ORDERS = ['stars', 'name', 'recent', 'time', 'made', 'forgotten', 'kcal'];
const RECIPE_TIME_LIMITS = [15, 30, 60]; // "Hasta n min" del filtro "Tiempo" (C-9)

// Media de las estrellas puestas (1 o 2 personas); null si nadie ha puntuado (C-15)
function recipeAverage(recipe) {
  const given = (recipe.estrellas || []).map((s) => s.estrellas);
  if (!given.length) return null;
  return given.reduce((sum, n) => sum + n, 0) / given.length;
}

// "4,5": la media con un decimal (C-4)
function averageText(average) {
  return average.toFixed(1).replace('.', ',');
}

// ----- Nutrición por ración (037-kcal-por-racion) -----

// Un valor de la nutrición como número, o null si no hay (clave que falta en una copia o una
// fila de una versión anterior, vacío o no numérico) (D-8)
function nutrientValue(recipe, key) {
  const value = recipe[key] ?? null;
  if (value === null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

// "12,5" o "25": el valor con coma decimal; '' si no hay (C-1, D-8)
function nutritionValueText(value) {
  const number = nutrientValue({ value }, 'value');
  return number === null ? '' : String(number).replace('.', ',');
}

// Línea del detalle: "450 kcal/ración · P 25 g · G 18 g · H 12,5 g", solo con lo que hay; sin
// kcal, "Por ración · …"; sin nada, '' (C-9 a C-11)
function nutritionText(recipe) {
  const macros = [['proteinas', 'P'], ['grasas', 'G'], ['hidratos', 'H']]
    .filter(([key]) => nutrientValue(recipe, key) !== null)
    .map(([key, letter]) => `${letter} ${nutritionValueText(recipe[key])} g`);
  const kcal = nutrientValue(recipe, 'kcal');
  if (kcal === null && !macros.length) return '';
  return [kcal === null ? 'Por ración' : nutritionValueText(kcal) + ' kcal/ración', ...macros].join(' · ');
}

// Tarjeta de la lista: nombre; "★ 4,5" o "Sin puntuar", y " · 45 min" si tiene tiempo;
// etiquetas unidas con " · " (C-4). Con contadores y el orden 'made', " · Hecha n veces"; con
// 'forgotten', " · Última el 20 nov"; sin hechas, " · Nunca hecha" (032 C-8, D-6)
function recipeLine(recipe, { order, counts = null, today } = {}) {
  const average = recipeAverage(recipe);
  const parts = [average === null ? 'Sin puntuar' : '★ ' + averageText(average)];
  if (recipe.tiempo) parts.push(recipe.tiempo + ' min');
  const kcal = nutrientValue(recipe, 'kcal');
  if (kcal !== null) parts.push(nutritionValueText(kcal) + ' kcal'); // 037 C-8
  const info = (order === 'made' || order === 'forgotten') ? madeInfo(counts, recipe.id) : null;
  if (info && !info.veces) parts.push('Nunca hecha');
  else if (info && order === 'made') parts.push(info.veces === 1 ? 'Hecha 1 vez' : `Hecha ${info.veces} veces`);
  else if (info) parts.push('Última el ' + shortDate(info.ultima, today));
  return { name: recipe.nombre, info: parts.join(' · '), tags: (recipe.etiquetas || []).join(' · ') };
}

// Etiquetas usadas en las recetas, una por equivalencia (la primera forma que aparece), en
// orden alfabético español (C-8)
function usedTags(recipes) {
  const byKey = new Map();
  recipes.forEach((recipe) => (recipe.etiquetas || []).forEach((tag) => {
    const key = articleKey(tag);
    if (!byKey.has(key)) byKey.set(key, tag);
  }));
  return [...byKey.values()].sort(ARTICLE_COLLATOR.compare);
}

// Recetas que cumplen a la vez la búsqueda (nombre o nombre de un ingrediente; vacía, todas),
// todas las etiquetas marcadas (equivalentes; 041 C-1) y el tiempo máximo (sin tiempo, fuera)
// (C-7 a C-10; la búsqueda no mira etiquetas, D-20)
function filterRecipes(recipes, { text = '', tags = [], maxTime = null } = {}) {
  const searching = searchKey(text) !== '';
  const marked = new Set(tags.map(articleKey));
  return recipes.filter((recipe) => {
    if (searching && !matchesWord(recipe.nombre, text)
      && !(recipe.ingredientes || []).some((ing) => matchesWord(ing.nombre, text))) return false;
    if (marked.size) {
      const own = new Set((recipe.etiquetas || []).map(articleKey));
      for (const tag of marked) if (!own.has(tag)) return false;
    }
    if (maxTime !== null && !(recipe.tiempo && recipe.tiempo <= maxTime)) return false;
    return true;
  });
}

// Etiquetas marcadas que siguen usándose en alguna receta, en su orden (C-51)
function keptTags(marked, recipes) {
  const used = new Set(usedTags(recipes).map(articleKey));
  return marked.filter((tag) => used.has(articleKey(tag)));
}

// Copia ordenada: 'stars' (media de mayor a menor, sin puntuar al final), 'name' (A-Z en
// español), 'recent' (la última añadida primero) o 'time' (de menor a mayor, sin tiempo al
// final); a igualdad, por nombre (C-11). 'kcal': de menos a más, sin kcal al final (037 C-12). Con los contadores (032 C-6, C-7): 'made' (más veces
// primero, nunca hechas al final) o 'forgotten' (nunca hechas primero y luego la última más
// antigua); sin contadores cargados, por nombre (D-2)
function sortRecipes(recipes, order, counts = null) {
  const compare = recipeCompare(order, counts);
  return [...recipes].sort((a, b) => compare(a, b) || recipeByName(a, b));
}

const recipeByName = (a, b) => ARTICLE_COLLATOR.compare(a.nombre, b.nombre);

// Comparación de un orden, sin el desempate por nombre (sortRecipes, recipeSuggestions)
function recipeCompare(order, counts) {
  // Números de menor a mayor con los vacíos (null) al final
  const nullsLast = (x, y) => (x === null) - (y === null) || (x === null ? 0 : x - y);
  const times = (recipe) => madeInfo(counts, recipe.id)?.veces ?? 0;
  const last = (recipe) => madeInfo(counts, recipe.id)?.ultima ?? '';
  return {
    stars: (a, b) => {
      const x = recipeAverage(a);
      const y = recipeAverage(b);
      return nullsLast(x === null ? null : -x, y === null ? null : -y);
    },
    name: () => 0,
    recent: (a, b) => (a.creado_en < b.creado_en) - (a.creado_en > b.creado_en),
    time: (a, b) => nullsLast(a.tiempo || null, b.tiempo || null),
    made: (a, b) => times(b) - times(a),
    forgotten: (a, b) => (last(a) > last(b)) - (last(a) < last(b)), // nunca hecha: '' va primero
    kcal: (a, b) => nullsLast(nutrientValue(a, 'kcal'), nutrientValue(b, 'kcal')),
  }[order] || (() => 0);
}

// Orden guardado en el navegador si es uno válido; si no, "Estrellas" (C-41, D-11)
function storedRecipeOrder(value) {
  return RECIPE_ORDERS.includes(value) ? value : RECIPE_ORDERS[0];
}

// Nombre de un usuario en estrellas y "Añadida por": su nombre corto o, sin él, su inicial (C-46)
function userLabel(profile) {
  return (profile && (profile.nombre_corto || profile.inicial)) || '?';
}

// ===== Recetas en las comidas (030-recetas-comidas) =====

// Hasta 5 recetas cuyo nombre o algún ingrediente coincide con lo escrito, por estrellas (sin
// puntuar al final; a igualdad, la de más veces y luego por nombre, 032 C-9), sin la enlazada al
// plato; vacío o espacios, [] (C-1 a C-3, D-13)
function recipeSuggestions(recipes, typed, linkedId, counts = null) {
  if (searchKey(typed) === '') return [];
  const found = filterRecipes(recipes, { text: typed }).filter((item) => item.id !== linkedId);
  const byStars = recipeCompare('stars', counts);
  const byTimes = recipeCompare('made', counts);
  return found.sort((a, b) => byStars(a, b) || byTimes(a, b) || recipeByName(a, b)).slice(0, MAX_SUGGESTIONS);
}

// Plato copiado de una receta: nombre, personas, ingredientes (nombre, cantidad y unidad, en su
// orden), preparación como "Receta" y referencia; lo que falta, vacío (C-6, D-12)
function dishFromRecipe(recipe) {
  const text = (value) => (typeof value === 'string' ? value : '');
  return {
    nombre: text(recipe.nombre), personas: savedPersons(recipe.personas),
    ingredientes: dishIngredients(recipe).map((item) => ({
      nombre: text(item.nombre), cantidad: item.cantidad ?? null, unidad: item.unidad ?? null,
    })),
    receta: text(recipe.preparacion), referencia: text(recipe.referencia),
  };
}

// El plato en bruto tiene algo más que el nombre: personas, algún ingrediente escrito
// (nombre, cantidad o unidad), receta o referencia (C-7)
function dishHasMoreThanName(rawDish) {
  return Boolean((rawDish.persons || '').trim() || rawDish.recipe.trim() || rawDish.reference.trim())
    || rawDish.rows.some((row) => !isIngredientRowEmpty(row));
}

// Id de la marca del plato (link = { id, name }) si su nombre sigue siendo equivalente al de
// la marca; si no, o sin marca, null (C-18, C-19, D-2)
function keptRecipeLink(name, link) {
  if (!link) return null;
  return articleKey(name) === articleKey(link.name) ? link.id : null;
}

// Línea bajo el nombre de un plato con marca: el nombre actual de la receta (o, si no está,
// el de la marca), el aviso de que dejará de estar enlazado o, sin marca, null (C-44, D-19)
function recipeLinkText(name, link, recipes) {
  if (!link) return null;
  if (keptRecipeLink(name, link) === null) return 'Al guardar dejará de estar enlazado a la receta.';
  const current = recipes.find((item) => item.id === link.id);
  return 'Receta de la biblioteca: ' + (current ? current.nombre : link.name);
}

// Platos leídos con la marca recetaId en el plato index, o null si ese plato ya no existe o
// su nombre no es equivalente al de cuando se pulsó "Guardar como receta" (C-29, C-30, D-4)
function linkedDishes(platos, index, name, recetaId) {
  if (!Array.isArray(platos)) return null;
  const dish = platos[index];
  if (!isObject(dish) || typeof dish.nombre !== 'string' || articleKey(dish.nombre) !== articleKey(name)) return null;
  return platos.map((item, i) => (i === index ? { ...item, receta_id: recetaId } : item));
}

// Receta cargada de la marca del plato, o null sin marca o con la receta borrada (C-24, D-6)
function linkedRecipe(dish, recipes) {
  if (!isObject(dish) || typeof dish.receta_id !== 'string') return null;
  return recipes.find((item) => item.id === dish.receta_id) || null;
}

// Pregunta antes de copiar una receta sobre un plato con algo más que el nombre (C-7, D-11)
function replaceDishText(name) {
  return `¿Sustituir el plato por la receta «${name}»? Se perderá lo que has escrito en él.`;
}

// ----- Formulario, "Guardar como receta", buscador, copia y errores (T4) -----

const MAX_TAG_LENGTH = 30; // caracteres de una etiqueta (C-42; etiquetas_validas)
const MAX_TAGS = 10; // etiquetas de una receta (C-42)
const TAGS_LIMIT_MESSAGE = 'Una receta puede tener 10 etiquetas como mucho.';
const TIME_ERROR = 'Escribe el tiempo como un número entero de minutos, del 1 al 999.';
const RECIPE_NAME_ERROR = 'Escribe el nombre de la receta.';
const KCAL_ERROR = 'Escribe las kcal como un número entero, del 1 al 9999.'; // 037 C-3
const macroError = (what) => `Escribe ${what} en gramos, del 0 al 999, con un decimal como mucho.`;
const MACRO_ERRORS = { // 037 C-4
  protein: macroError('las proteínas'), fat: macroError('las grasas'), carbs: macroError('los hidratos'),
};
const RECIPE_CHANGED_MESSAGE = 'Esta receta se ha cambiado desde otro sitio. Cancela y vuelve a abrirla para ver los cambios.'; // C-31
const RECIPE_GONE_MESSAGE = 'Esta receta ya no existe; puede que la haya borrado la otra persona.'; // C-30, C-32
const NO_COPY_RECIPES_TEXT = 'Sin recetas guardadas en este dispositivo.'; // C-33
const SEARCH_NO_RECIPES_TEXT = 'Ninguna receta coincide.'; // C-27

// Etiqueta en una línea, sin espacios repetidos ni en los extremos, y con 30 caracteres como
// mucho (lo que sobra no entra); cuenta caracteres, como char_length (C-42)
function cleanTag(text) {
  return Array.from(cleanIngredientName(text)).slice(0, MAX_TAG_LENGTH).join('').trimEnd();
}

// Añade lo escrito a las etiquetas de la receta: { tags, error }. Con la forma de una ya usada
// equivalente (used); vacía o repetida en la receta, no cambia nada; la undécima, error (C-20, C-42)
function addTag(tags, text, used) {
  const tag = cleanTag(text);
  const key = articleKey(tag);
  if (!tag || tags.some((t) => articleKey(t) === key)) return { tags, error: null };
  if (tags.length >= MAX_TAGS) return { tags, error: TAGS_LIMIT_MESSAGE };
  return { tags: [...tags, used.find((t) => articleKey(t) === key) ?? tag], error: null };
}

// Hasta 5 etiquetas usadas (en su orden) con alguna palabra que empieza por lo escrito, sin las
// equivalentes a las que ya tiene la receta (C-20)
function tagSuggestions(used, typed, tags) {
  const taken = new Set(tags.map(articleKey));
  return used.filter((tag) => matchesTyped(tag, typed) && !taken.has(articleKey(tag)))
    .slice(0, MAX_SUGGESTIONS);
}

// "Tiempo (min)": { tiempo: n } de 1 a 999, { tiempo: null } si está vacío o { invalid: true } (C-19)
function timeFromField(text) {
  const clean = (text || '').trim();
  if (!clean) return { tiempo: null };
  const value = Number(clean);
  if (!/^\d{1,3}$/.test(clean) || value < 1) return { invalid: true };
  return { tiempo: value };
}

// "kcal": { value: n } de 1 a 9999, { value: null } si está vacía o { invalid: true } (037 C-3, D-7)
function kcalFromField(text) {
  const clean = (text || '').trim();
  if (!clean) return { value: null };
  if (!/^\d{1,4}$/.test(clean) || Number(clean) < 1) return { invalid: true };
  return { value: Number(clean) };
}

// Proteínas, grasas o hidratos: gramos de 0 a 999 con coma o punto y un decimal como mucho
// (037 C-4, C-5, D-7)
function macroFromField(text) {
  const clean = (text || '').trim();
  if (!clean) return { value: null };
  const value = Number(clean.replace(',', '.'));
  if (!/^\d{1,3}([.,]\d)?$/.test(clean) || value > 999) return { invalid: true };
  return { value };
}

// Valida el formulario de receta en bruto (los campos de un plato, más time, kcal, protein, fat,
// carbs, notes y tags ya limpias): { data } con las claves de la tabla, o { error, invalid }.
// Orden: nombre, personas, tiempo, kcal, proteínas, grasas, hidratos, ingredientes y referencia;
// sale el mensaje del primero y se marcan todos (C-18, C-19; D-7; 037 C-3, C-4, D-7)
function validateRecipeForm(raw) {
  const dish = validateDish(raw, 0, RECIPE_NAME_ERROR);
  const time = timeFromField(raw.time);
  // Campos propios de la receta, entre las personas y los ingredientes, en su orden
  const own = [
    { field: 'time', key: 'tiempo', result: { ...time, value: time.tiempo }, error: TIME_ERROR },
    { field: 'kcal', key: 'kcal', result: kcalFromField(raw.kcal), error: KCAL_ERROR },
    { field: 'protein', key: 'proteinas', result: macroFromField(raw.protein), error: MACRO_ERRORS.protein },
    { field: 'fat', key: 'grasas', result: macroFromField(raw.fat), error: MACRO_ERRORS.fat },
    { field: 'carbs', key: 'hidratos', result: macroFromField(raw.carbs), error: MACRO_ERRORS.carbs },
  ];
  const wrong = own.filter((item) => item.result.invalid);
  if (!dish.error && !wrong.length) {
    const { nombre, personas, ingredientes, receta, referencia } = dish.dish;
    const values = Object.fromEntries(own.map((item) => [item.key, item.result.value]));
    return { data: {
      nombre, personas, tiempo: values.tiempo, ingredientes, preparacion: receta,
      notas: raw.notes.trim(), referencia, etiquetas: raw.tags,
      kcal: values.kcal, proteinas: values.proteinas, grasas: values.grasas, hidratos: values.hidratos,
    } };
  }
  const invalid = dish.invalid || [];
  // Lo que va antes de los campos propios: el nombre del plato (sin fila) y las personas
  const before = invalid.filter((item) => item.row === undefined && (item.field === 'name' || item.field === 'persons'));
  const after = invalid.slice(before.length);
  if (!wrong.length) return dish;
  return {
    error: before.length ? dish.error : wrong[0].error,
    invalid: [...before, ...wrong.map((item) => ({ dish: 0, field: item.field })), ...after],
  };
}

// Datos de "Añadir receta" desde un plato: nombre, personas, ingredientes, preparación (su
// "Receta") y referencia; lo demás vacío. Una copia: la comida no cambia (C-26)
function recipeFromDish(dish) {
  const text = (value) => (typeof value === 'string' ? value : '');
  return {
    nombre: text(dish.nombre), personas: savedPersons(dish.personas), tiempo: null,
    ingredientes: dishIngredients(dish).map((item) => ({ nombre: item.nombre, cantidad: item.cantidad, unidad: item.unidad })),
    preparacion: text(dish.receta), notas: '', referencia: text(dish.referencia), etiquetas: [],
    kcal: null, proteinas: null, grasas: null, hidratos: null, // "Por ración" vacía (037 C-6)
  };
}

// Grupo "Recetas" del buscador: las que coinciden por nombre, ingrediente o etiqueta, en orden
// alfabético, cada una con su motivo (null si coincide el nombre; si no, el primer ingrediente
// y luego la primera etiqueta que coinciden) (C-27; preparación y notas no cuentan)
function recipeSearchResults(recipes, typed) {
  if (searchKey(typed) === '') return [];
  return sortRecipes(recipes, 'name').map((item) => {
    let reason = null;
    if (!matchesWord(item.nombre, typed)) {
      const ingredient = dishIngredients(item).find((ing) => matchesWord(ing.nombre, typed));
      const tag = (item.etiquetas || []).find((t) => matchesWord(t, typed));
      if (ingredient) reason = 'Ingrediente: ' + formatIngredient(ingredient);
      else if (tag) reason = 'Etiqueta: ' + tag;
      else return null;
    }
    return { id: item.id, name: item.nombre, reason };
  }).filter(Boolean);
}

// Recetas y perfiles de la copia guardada; null si no hay copia, es de una versión anterior o
// algún campo no es una lista de objetos (C-33, D-9)
function copyRecipes(copy) {
  const objects = (value) => Array.isArray(value) && value.every(isObject);
  if (!objects(copy?.recipes) || !objects(copy?.profiles)) return null;
  return { recipes: copy.recipes, profiles: copy.profiles };
}

// Qué hacer con lo que devuelven guardar_receta ({ resultado, … }) o puntuar_receta (texto):
// 'saved', 'changed' (C-31), 'deleted' (C-32) o 'error'
function recipeSaveOutcome(result) {
  const value = isObject(result) ? result.resultado : result;
  return { guardada: 'saved', puntuada: 'saved', cambiada: 'changed', borrada: 'deleted' }[value] ?? 'error';
}

const RECIPE_ERROR_PREFIXES = {
  load: 'No se han podido cargar las recetas. ',
  save: '', // en el formulario, solo la causa, como al guardar una comida
  rate: 'No se ha podido guardar la puntuación. ',
  delete: 'No se ha podido borrar la receta. ',
};

// Error de las recetas: prefijo de la acción ('load', 'save', 'rate', 'delete') y la causa de
// siempre; al guardar, un nombre repetido (23505) nombra la receta (C-35, C-43, C-48)
function recipeErrorMessage(action, error, online, name) {
  if (action === 'save' && error?.code === '23505') return `Ya hay una receta «${name}».`;
  return RECIPE_ERROR_PREFIXES[action] + translateError(error, online);
}

// ----- Detalle de receta (T7, D-22) -----

// "Para 4 personas · 45 min": solo lo que la receta tiene; sin nada, '' (C-12)
function recipeFacts(recipe) {
  const parts = [personsText(recipe.personas), recipe.tiempo ? recipe.tiempo + ' min' : null];
  return parts.filter(Boolean).join(' · ');
}

// "★★★★☆": n estrellas llenas de 5
function starsText(n) {
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

// "Diego ★★★★★ · Laura ★★★★☆": quien ha puntuado, con su nombre corto o inicial, por nombre;
// sin nadie, '' (C-12, C-46)
function ratingsText(recipe, profiles) {
  const byUser = new Map((profiles || []).map((p) => [p.usuario, p]));
  return (recipe.estrellas || [])
    .map((s) => ({ label: userLabel(byUser.get(s.usuario)), stars: s.estrellas }))
    .sort((a, b) => ARTICLE_COLLATOR.compare(a.label, b.label))
    .map((r) => `${r.label} ${starsText(r.stars)}`)
    .join(' · ');
}

// Mis estrellas en la receta (1-5), o null si no la he puntuado (C-15)
function myStars(recipe, userId) {
  const mine = (recipe.estrellas || []).find((s) => s.usuario === userId);
  return mine ? mine.estrellas : null;
}

// Estrellas tras tocar una: la que ya tengo las quita (null) (C-15)
function nextStars(current, tapped) {
  return tapped === current ? null : tapped;
}

// Confirmación de borrar una receta (C-24)
function recipeDeleteText(recipe) {
  return `¿Borrar la receta «${recipe.nombre}»?`;
}

// Otra receta cargada con nombre equivalente, sin contar la que se edita (id); o null (C-23, D-23)
function sameNameRecipe(recipes, name, id) {
  const key = articleKey(name);
  return recipes.find((r) => r.id !== id && articleKey(r.nombre) === key) || null;
}

// Confirmación antes de guardar con el nombre de una receta que ya existe (C-23)
function recipeExistsText(name) {
  return `Ya hay una receta «${name}». ¿Quieres editarla? Se perderá lo que has escrito.`;
}

// Aviso tras guardar desde "Guardar como receta", que sigue en Comidas (C-44, C-49)
function recipeSavedText(name) {
  return `Receta «${name}» guardada.`;
}

// La receta se guardó pero el plato no quedó enlazado (030 C-29)
function recipeLinkFailedText(name) {
  return `Receta «${name}» guardada, pero no se ha podido enlazar con la comida.`;
}

// ===== 027-colores-avisos: tipos de aviso (D-1) =====

// Tipos de aviso de la franja: error (rojo), informativo (berenjena), confirmación (caballa)
const NOTICE_TYPES = ['error', 'info', 'confirmation'];
const CONFIRMATION_MS = 5000; // C-1

// Milisegundos hasta que el aviso se quita solo, o null si se queda fijo (C-1, C-4, C-5)
function noticeDuration(type) {
  return type === 'confirmation' ? CONFIRMATION_MS : null;
}

// El temporizador del aviso número timerId solo lo quita si sigue a la vista: si otro aviso
// lo sustituyó o se cerró con ✕, no toca nada (C-2, C-3)
function timerMayHide(timerId, visibleId) {
  return visibleId !== null && timerId === visibleId;
}

// Id del usuario de la sesión que guardó supabase-js, o null; para "Tus estrellas" también en
// modo copia, sin red (C-12, C-34). Misma validez que storedSessionEmail
function storedSessionUserId(text) {
  if (!storedSessionEmail(text)) return null;
  const id = JSON.parse(text).user.id;
  return typeof id === 'string' && id !== '' ? id : null;
}

// ===== 028-gestion-etiquetas: grupos de etiquetas y acciones (T2) =====

const TAGS_EMPTY_TEXT = 'Todavía no hay etiquetas.'; // C-8
const TAG_NAME_ERROR = 'Escribe el nombre de la etiqueta.'; // C-19
const TAG_GONE_MESSAGE = 'Esta etiqueta ya no existe; puede que la haya cambiado la otra persona.'; // C-31, C-32
// Desempate de formas: alfabético en español y, si aun así empatan, por código
const TAG_FORM_COLLATOR = new Intl.Collator('es');

// Etiquetas en uso, una por equivalencia (articleKey, como clave_articulo): { key, tag, forms,
// count }. tag es la forma usada en más recetas (a igualdad, la primera en orden alfabético);
// count, las recetas que tienen alguna forma. En orden alfabético español (C-7, C-8, C-10)
function tagGroups(recipes) {
  const byKey = new Map();
  recipes.forEach((recipe) => {
    const seen = new Set();
    (recipe.etiquetas || []).forEach((tag) => {
      const key = articleKey(tag);
      if (!byKey.has(key)) byKey.set(key, { key, forms: new Map(), count: 0 });
      const group = byKey.get(key);
      group.forms.set(tag, (group.forms.get(tag) || 0) + 1);
      if (!seen.has(key)) group.count += 1;
      seen.add(key);
    });
  });
  const byForm = (a, b) => TAG_FORM_COLLATOR.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
  return [...byKey.values()].map((group) => {
    const forms = [...group.forms.keys()];
    const tag = [...forms].sort((a, b) => group.forms.get(b) - group.forms.get(a) || byForm(a, b))[0];
    return { key: group.key, tag, forms, count: group.count };
  }).sort((a, b) => ARTICLE_COLLATOR.compare(a.tag, b.tag) || byForm(a.tag, b.tag));
}

// "1 receta" o "n recetas" (Definiciones)
function recipeCountText(n) {
  return n === 1 ? '1 receta' : `${n} recetas`;
}

// Fila de la lista y título del diálogo: "pasta · 4 recetas" (C-7, C-13)
function tagRowText(group) {
  return `${group.tag} · ${recipeCountText(group.count)}`;
}

// Qué hace "Renombrar" con lo escrito: { action: 'error', error } si queda vacío (C-19);
// 'none' si no cambia y la etiqueta tiene una sola forma (C-20), o 'gone' con el aviso si
// además ya no está en ninguna receta (C-31); 'merge' con target (el grupo de la otra) si es
// equivalente a otra en uso (C-21); si no, 'rename' con el nombre limpio y de 30 caracteres
// como mucho (C-16 a C-18, C-20 con dos formas)
function tagRenameAction(group, typed, groups) {
  const name = cleanTag(typed);
  if (!name) return { action: 'error', error: TAG_NAME_ERROR };
  if (name === group.tag && group.forms.length === 1) {
    return group.count === 0 ? { action: 'gone', message: TAG_GONE_MESSAGE } : { action: 'none' };
  }
  const key = articleKey(name);
  const target = key === group.key ? null : groups.find((g) => g.key === key);
  return target ? { action: 'merge', target } : { action: 'rename', name };
}

// Las demás etiquetas en uso para "Unir con…", en el orden de la lista (C-22, C-23)
function mergeTargets(groups, key) {
  return groups.filter((g) => g.key !== key);
}

// Confirmación de unir (C-21, C-24)
function tagMergeText(from, to) {
  return `¿Unir «${from}» con «${to}»?`;
}

// Confirmación de quitar una etiqueta de sus recetas (C-26)
function tagDeleteText(group) {
  return `¿Quitar la etiqueta «${group.tag}» de ${recipeCountText(group.count)}? Las recetas no se borran.`;
}

// Qué hacer con lo que devuelve cambiar_etiqueta: 'done', 'gone' (la etiqueta o la elegida para
// unir ya no existe: TAG_GONE_MESSAGE, C-31, C-32) o 'error'
function tagChangeOutcome(result) {
  const value = isObject(result) ? result.resultado : null;
  if (['renombrada', 'unida', 'quitada'].includes(value)) return 'done';
  if (value === 'no_existe' || value === 'destino_no_existe') return 'gone';
  return 'error';
}

// Confirmación tras la acción, según lo que hizo la función (C-41, D-4)
function tagDoneText(tag, result) {
  if (result.resultado === 'renombrada') return `Etiqueta «${tag}» renombrada a «${result.forma}».`;
  if (result.resultado === 'unida') return `Etiqueta «${tag}» unida con «${result.forma}».`;
  return `Etiqueta «${tag}» quitada de ${recipeCountText(result.recetas)}.`;
}

// ===== Planificar desde la receta y "Hecha n veces" (032-planificar-receta) =====

// Tablas fijas, como el aviso del modo copia: Intl no da lo mismo en Node y Chrome (D-4)
const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

// 'aaaa-mm-dd' → "20 nov"; si no es del año de hoy, "14 mar 2025" (Definiciones)
function shortDate(isoDate, today) {
  const date = fromISODate(isoDate);
  const year = date.getFullYear() === today.getFullYear() ? '' : ' ' + date.getFullYear();
  return `${date.getDate()} ${MONTH_SHORT[date.getMonth()]}${year}`;
}

// Contadores de una receta: su fila, "nunca hecha" si no tiene, o null sin contadores
// cargados (D-2)
function madeInfo(counts, recipeId) {
  if (!counts) return null;
  return counts.get(recipeId) || { veces: 0, ultima: null, proxima: null };
}

// "Hecha 2 veces · última el 20 nov · próxima el 27 nov" o "Nunca hecha"; sin contadores, ''
// (C-1, C-3)
function madeText(info, today) {
  if (!info) return '';
  const next = info.proxima ? ' · próxima el ' + shortDate(info.proxima, today) : '';
  if (!info.veces) return 'Nunca hecha' + next;
  const times = info.veces === 1 ? '1 vez' : info.veces + ' veces';
  return `Hecha ${times} · última el ${shortDate(info.ultima, today)}${next}`;
}

// Filas de contar_recetas → mapa por receta; null si algo no tiene la forma esperada (D-2, D-3)
function cleanRecipeCounts(rows) {
  const isDate = (value) => value === null || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value));
  const valid = Array.isArray(rows) && rows.every((row) => isObject(row) &&
    typeof row.receta_id === 'string' && Number.isInteger(row.veces) && row.veces >= 0 &&
    isDate(row.ultima) && isDate(row.proxima) && (row.veces === 0) === (row.ultima === null));
  if (!valid) return null;
  return new Map(rows.map((row) => [row.receta_id, { veces: row.veces, ultima: row.ultima, proxima: row.proxima }]));
}

// Contadores de la copia; null si es de una versión anterior o el campo está mal (C-27, D-3)
function copyRecipeCounts(copy) {
  return cleanRecipeCounts(copy?.recipeCounts);
}

const MEAL_ARTICLES = { desayuno: 'el desayuno', comida: 'la comida', cena: 'la cena' };

// Los 7 días de la ventana desde el lunes: fecha, "Lunes 23", si es hoy, y sus tres casillas
// con el tipo, "—" o los platos, y el estado: 'free' (libre), 'expandable' (comida o cena con
// un plato) o 'full' (dos platos, o desayuno con comida) (Definiciones; C-11, D-9)
function plannerSlots(meals, monday, today) {
  const byKey = new Map(meals.map((meal) => [mealKey(meal.fecha, meal.tipo), meal]));
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const iso = toISODate(date);
    const weekday = WEEKDAY_NAMES[date.getDay()];
    return {
      date: iso,
      title: weekday[0].toUpperCase() + weekday.slice(1) + ' ' + date.getDate(),
      isToday: isSameDay(date, today),
      slots: MEAL_TYPES.map(({ id, name }) => {
        const meal = byKey.get(mealKey(iso, id)) || null;
        let state = 'free';
        if (meal) state = id !== 'desayuno' && meal.platos.length === 1 ? 'expandable' : 'full';
        return { type: id, label: name, state, text: meal ? dishNames(meal) : '—', meal };
      }),
    };
  });
}

// "Lentejas planificada para la cena del viernes, 27 de noviembre." (" de 2027" si no es del
// año de hoy), con el tipo y la fecha guardados (C-19, C-20)
function plannedText(name, type, isoDate, today) {
  const date = fromISODate(isoDate);
  const year = date.getFullYear() === today.getFullYear() ? '' : ' de ' + date.getFullYear();
  return `${name} planificada para ${MEAL_ARTICLES[type]} del ${WEEKDAY_NAMES[date.getDay()]}, ` +
    `${date.getDate()} de ${MONTH_NAMES[date.getMonth()]}${year}.`;
}

// --- Novedades guiadas (034) ---

// Versiones con novedades, de la más nueva a la más vieja: número, fecha de publicación,
// puntos y los pasos de su tour (D-1). Los textos sirven para cualquier usuario (C-9).
const NEWS = [
  {
    version: '6.7.2',
    date: '2026-12-25',
    points: [
      'En Recetas, y al elegir una receta para una comida, toca ✕ en «Buscar por nombre o ingrediente» para borrar lo escrito de una vez.',
    ],
    tour: [],
  },
  {
    version: '6.7.1',
    date: '2026-12-08',
    points: [
      'En Recetas, al marcar varias etiquetas salen solo las recetas que las tienen todas: por ejemplo, ensalada y pescado para ver las ensaladas con pescado.',
    ],
    tour: [],
  },
  {
    version: '6.7',
    date: '2026-12-06',
    points: [
      'En el modo cocina, toca ⏱ junto a un paso para empezar su cuenta atrás; puedes llevar varias a la vez, pausarlas o sumar un minuto.',
      'Al acabar, suena, vibra y parpadea; si recargas, siguen contando.',
    ],
    tour: ['cookTimers'],
  },
  {
    version: '6.6',
    date: '2026-12-04',
    points: [
      '«Cocinar», en el detalle de una receta y en cada plato del calendario, abre la receta a pantalla completa, con letra grande que puedes ajustar y sin que se apague la pantalla.',
      'Toca un ingrediente o un paso para tacharlo; no pierdes por dónde ibas aunque la app se cierre.',
    ],
    tour: ['cook'],
  },
  {
    version: '6.5',
    date: '2026-12-03',
    points: [
      'Las recetas guardan sus kcal y macros por ración (proteínas, grasas e hidratos): se ven en el detalle, y las kcal también en la lista.',
      '«Ordenar» › «Menos kcal» pone primero las recetas con menos kcal por ración.',
      '«Desde una web» y «Rellenar» traen las kcal y los macros si la web los tiene.',
    ],
    tour: ['kcalOrder', 'nutrition'],
  },
  {
    version: '6.4',
    date: '2026-12-01',
    points: [
      'Trae una receta de una web: pega su enlace en «Desde una web» (Recetas) o pulsa «Rellenar» junto a la referencia, revísala y guárdala.',
    ],
    tour: ['webRecipe', 'fillRecipe'],
  },
  {
    version: '6.3',
    date: '2026-11-30',
    points: [
      'La preparación, las notas y la receta de cada plato se pueden escribir con pasos numerados, viñetas, subtítulos, negrita y cursiva, con los botones de encima del campo.',
    ],
    tour: ['formatText'],
  },
  {
    version: '6.2.4',
    date: '2026-11-29',
    points: [
      'Al añadir una comida, «Recetas», junto al nombre del plato, abre vuestras recetas para elegir una.',
      'En el detalle de una comida, «Ver receta» abre la receta de ese plato.',
      'En una receta, «Planificar» la pone en un día de la semana, y «Hecha n veces» dice cuántas veces se ha hecho.',
      'La lista de recetas se puede ordenar por «Más hechas» o «Hace más tiempo que no se hace».',
      'Nuevo: esta ventana. Cada versión contará aquí lo nuevo; vuelve a verla desde tu menú → «Novedades».',
    ],
    tour: ['addRecipe', 'viewRecipe', 'plan', 'made', 'order', 'news'],
  },
];

// Sitio de cada paso, en la línea de encima del texto (034 C-34, D-23)
const TOUR_PLACES = {
  addRecipe: 'Comidas › Añadir comida',
  viewRecipe: 'Comidas › Detalle de la comida',
  plan: 'Recetas › Receta',
  made: 'Recetas › Receta',
  order: 'Recetas › Lista',
  news: 'Menú del usuario',
  formatText: 'Recetas › Añadir receta',
  webRecipe: 'Recetas',
  fillRecipe: 'Recetas › Añadir receta',
  kcalOrder: 'Recetas',
  nutrition: 'Recetas › Añadir receta',
  cook: 'Recetas › Receta',
  cookTimers: 'Recetas › Receta',
};

// Texto del bocadillo de cada paso del tour, que empieza por el sitio (C-9, C-34)
const TOUR_TEXTS = {
  addRecipe: 'En Comidas, al añadir una comida, pulsa «Recetas» para elegir una receta para este plato.',
  viewRecipe: 'En Comidas, en el detalle de una comida, «Ver receta» abre la receta de ese plato.',
  plan: 'En Recetas, dentro de una receta, «Planificar» la pone en un día de la semana.',
  made: 'En Recetas, dentro de una receta, aquí ves cuántas veces se ha hecho y cuándo.',
  order: 'En Recetas, en la lista, ordena por «Más hechas» o por las que hace más tiempo que no se hacen.',
  news: 'En tu menú (el círculo de arriba), aquí vuelves a ver las novedades y su tour.',
  formatText: 'En Recetas, al añadir una receta, estos botones dan formato al texto: pasos numerados, viñetas, subtítulos, negrita y cursiva. También en las notas y en la receta de cada comida.',
  webRecipe: 'En Recetas, «Desde una web» trae una receta pegando su enlace: rellena el formulario para que la revises antes de guardarla.',
  fillRecipe: 'En Recetas, al añadir o editar una receta, «Rellenar» trae lo que dice la web de «Referencia».',
  kcalOrder: 'En Recetas, «Ordenar» › «Menos kcal» pone primero las recetas con menos kcal por ración.',
  nutrition: 'En Recetas, al añadir o editar una receta, «Por ración» guarda sus kcal y macros; «Desde una web» y «Rellenar» los traen si la web los tiene.',
  cook: 'En Recetas, dentro de una receta, «Cocinar» la abre a pantalla completa, con letra grande; toca un ingrediente o un paso para tacharlo.',
  cookTimers: 'En Recetas, al cocinar, los tiempos de la preparación tienen un botón ⏱ para empezar un temporizador.',
};

const isVersion = (value) => typeof value === 'string' && /^\d+(\.\d+)*$/.test(value);

// Compara dos versiones número a número: > 0 si a es más nueva, < 0 si es más vieja (D-2)
function compareVersions(a, b) {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (x[i] || 0) - (y[i] || 0);
    if (diff) return diff;
  }
  return 0;
}

// Clave de localStorage de la marca de un diseño (C-7)
function newsDesignKey(isPc) {
  return isPc ? 'news-pc' : 'news-mobile';
}

// Qué versiones salen al entrar y, en un navegador nuevo, qué marca se guarda sin abrir nada
// (C-1, C-2, C-26, C-28, D-3). Una marca que no es una versión cuenta como sin marca.
function newsOnEntry({ versions, seen, otherSeen, hadApp }) {
  if (!versions.length) return { show: [], markSeen: null };
  if (isVersion(seen)) return { show: versions.filter((v) => compareVersions(v.version, seen) > 0), markSeen: null };
  if (hadApp || isVersion(otherSeen)) return { show: [versions[0]], markSeen: null };
  return { show: [], markSeen: versions[0].version };
}

// Marca que se guarda al cerrar la ventana: la más nueva que enseñaba, solo si sube (C-6, D-2)
function newsMarkOnClose(shown, stored) {
  if (!shown.length) return null;
  const newest = shown[0].version;
  return isVersion(stored) && compareVersions(newest, stored) <= 0 ? null : newest;
}

// "Versión 6.2.4 · 30 nov" (C-1, D-2)
function newsTitle(entry, today) {
  return `Versión ${entry.version} · ${shortDate(entry.date, today)}`;
}

// Pasos posibles del tour, en su orden: solo quita, nunca añade (C-10, C-19, D-9). ctx.built
// son los pasos que ya tienen código (D-18).
function tourSteps(ids, { built, hasMealDate, hasRecipes, hasCounts, hasCookRecipe }) {
  const possible = {
    addRecipe: true,
    viewRecipe: hasMealDate,
    plan: hasRecipes,
    made: hasRecipes && hasCounts,
    order: hasRecipes,
    news: true,
    formatText: true,
    webRecipe: true, // 036 T10: sin recetas ni red, también
    fillRecipe: true,
    kcalOrder: hasRecipes, // 037 D-11: como order
    nutrition: true, // 037 D-11: también sin red
    cook: hasCookRecipe, // 038 C-19: una receta con ingredientes o preparación
    cookTimers: hasCookRecipe, // 039 C-19: como cook
  };
  return ids.filter((id) => built.has(id) && possible[id] === true);
}

// "2 de 6", y si es el primer o el último paso (C-10, C-11)
function tourCounter(steps, index) {
  return { text: `${index + 1} de ${steps.length}`, first: index === 0, last: index === steps.length - 1 };
}

const TOUR_MAX_MEAL_DATES = 5;

// Fechas de comidas con una receta que existe (última y próxima de sus contadores), de la más
// cercana a hoy a la más lejana; a igual distancia, la de después; como mucho 5 (C-17, D-10)
function tourMealDates(counts, recipes, today) {
  if (!counts) return [];
  const todayISO = toISODate(today);
  const dates = new Set();
  for (const recipe of recipes) {
    const info = counts.get(recipe.id);
    if (info?.ultima) dates.add(info.ultima);
    if (info?.proxima) dates.add(info.proxima);
  }
  const distance = (date) => Math.round((fromISODate(date) - fromISODate(todayISO)) / 86400000);
  return [...dates]
    .sort((a, b) => Math.abs(distance(a)) - Math.abs(distance(b)) || distance(b) - distance(a))
    .slice(0, TOUR_MAX_MEAL_DATES);
}

const BUBBLE_MARGIN = 12; // px hasta el borde de la pantalla y hasta lo señalado (C-25)

// Sitio del bocadillo: debajo de lo señalado si cabe, si no encima, si no en el lado con más
// sitio pegado al borde; siempre dentro del ancho (C-25, D-7). Todo en px de la ventana.
function bubblePosition(target, bubble, viewport) {
  const m = BUBBLE_MARGIN;
  const bottom = target.top + target.height;
  let top;
  if (bottom + m + bubble.height <= viewport.height - m) top = bottom + m;
  else if (target.top - m - bubble.height >= m) top = target.top - m - bubble.height;
  else if (target.top >= viewport.height - bottom) top = m;
  else top = viewport.height - m - bubble.height;
  const center = target.left + target.width / 2 - bubble.width / 2;
  const left = Math.max(m, Math.min(center, viewport.width - m - bubble.width));
  return { top: Math.max(m, top), left };
}

// Teclas del tour: Esc sale, flechas pasan (C-13, D-16)
function tourKeyAction(key) {
  return { Escape: 'exit', ArrowRight: 'next', ArrowLeft: 'prev' }[key] || null;
}

// --- Texto con formato (035) ---

// Marcas de una línea, tras los espacios del principio (D-3); "espacio" es \s
const STEP_LINE = /^\s*(\d{1,3})([.)])\s+(.*)$/;
const BULLET_LINE = /^\s*([-•*])\s+(.*)$/;
const TITLE_LINE = /^\s*#+\s+(\S.*)$/;

// Qué es una línea: paso, viñeta, subtítulo o texto, con lo que va tras su marca (C-1 a C-4)
function lineKind(line) {
  let m = STEP_LINE.exec(line);
  if (m) return { type: 'step', text: m[3] };
  m = BULLET_LINE.exec(line);
  if (m) return { type: 'bullet', text: m[2] };
  m = TITLE_LINE.exec(line);
  if (m) return { type: 'title', text: m[1] };
  return { type: 'text', text: line };
}

// Bloques del detalle: texto (líneas tal cual), pasos (numerados por parte), viñetas y
// subtítulos. breakAfter: el tramo de texto acaba en línea en blanco y le sigue otro bloque,
// para que esa línea ocupe su alto (C-1 a C-4, C-8, D-2)
function formatBlocks(text) {
  if (!text) return [];
  const blocks = [];
  let stepCount = 0;
  for (const line of text.split(/\r?\n/)) {
    const kind = lineKind(line);
    const last = blocks[blocks.length - 1];
    if (kind.type === 'title') {
      blocks.push({ type: 'title', text: kind.text });
      stepCount = 0;
    } else if (kind.type === 'step') {
      stepCount++;
      if (last?.type === 'steps') last.items.push(kind.text);
      else blocks.push({ type: 'steps', start: stepCount, items: [kind.text] });
    } else if (kind.type === 'bullet') {
      if (last?.type === 'bullets') last.items.push(kind.text);
      else blocks.push({ type: 'bullets', items: [kind.text] });
    } else if (last?.type === 'text') {
      last.lines.push(line);
    } else {
      blocks.push({ type: 'text', lines: [line], breakAfter: false });
    }
  }
  blocks.forEach((block, i) => {
    if (block.type === 'text') block.breakAfter = i < blocks.length - 1 && /^\s*$/.test(block.lines[block.lines.length - 1]);
  });
  return blocks;
}

const isWordChar = (ch) => ch !== undefined && /[\p{L}\p{N}]/u.test(ch);
const isSpace = (ch) => ch === undefined || /\s/.test(ch);

// Dónde cierra la marca que abre en "open" (posición del cierre), o -1 (C-6, D-4)
function inlineClose(line, open, mark) {
  const from = open + mark.length;
  if (isSpace(line[from])) return -1;
  if (mark === '_' && isWordChar(line[open - 1])) return -1;
  for (let j = line.indexOf(mark, from + 1); j !== -1; j = line.indexOf(mark, j + 1)) {
    if (isSpace(line[j - 1])) continue;
    if (mark === '_' && isWordChar(line[j + 1])) continue;
    return j;
  }
  return -1;
}

// Trozos de una línea con su negrita y cursiva, de izquierda a derecha y por dentro (C-5, D-4)
function inlineSpans(line, bold = false, italic = false) {
  const spans = [];
  const push = (span) => {
    const last = spans[spans.length - 1];
    if (!span.text) return;
    if (last && last.bold === span.bold && last.italic === span.italic) last.text += span.text;
    else spans.push({ ...span });
  };
  let plain = '';
  let i = 0;
  while (i < line.length) {
    const mark = line.startsWith('**', i) ? '**' : line[i] === '_' ? '_' : null;
    const close = mark ? inlineClose(line, i, mark) : -1;
    if (close === -1) {
      plain += line[i];
      i++;
      continue;
    }
    push({ text: plain, bold, italic });
    plain = '';
    const inner = line.slice(i + mark.length, close);
    for (const span of inlineSpans(inner, bold || mark === '**', italic || mark === '_')) push(span);
    i = close + mark.length;
  }
  push({ text: plain, bold, italic });
  return spans;
}

// Edición mínima para pasar de value a next: el tramo que cambia y la selección (D-5)
function minimalEdit(value, next, selStart, selEnd) {
  const max = Math.min(value.length, next.length);
  let head = 0;
  while (head < max && value[head] === next[head]) head++;
  let tail = 0;
  while (tail < max - head && value[value.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  return { from: head, to: value.length - tail, text: next.slice(head, next.length - tail), selStart, selEnd };
}

// Aplica operaciones { at, del, ins } (ordenadas, sin solaparse) a un texto
function applyOps(value, ops) {
  let out = '';
  let pos = 0;
  for (const op of ops) {
    out += value.slice(pos, op.at) + op.ins;
    pos = op.at + op.del;
  }
  return out + value.slice(pos);
}

// Dónde queda una posición tras las operaciones; con after, una inserción justo en ella la
// deja detrás (el texto se mueve con ella)
function mapPos(p, ops, after) {
  let shift = 0;
  for (const op of ops) {
    if (op.del === 0 && op.at === p) {
      if (after) shift += op.ins.length;
    } else if (p >= op.at + op.del) {
      shift += op.ins.length - op.del;
    } else if (p > op.at) {
      return op.at + shift + op.ins.length;
    } else {
      break;
    }
  }
  return p + shift;
}

// Las líneas que toca una selección: una que acaba al principio de una línea no la toca (D-7)
function touchedLines(value, start, end) {
  const last = end > start && (end === 0 || value[end - 1] === '\n') ? end - 1 : end;
  const lines = [];
  let ls = value.lastIndexOf('\n', start - 1) + 1;
  while (true) {
    let le = value.indexOf('\n', ls);
    if (le === -1) le = value.length;
    lines.push({ start: ls, end: le, text: value.slice(ls, le) });
    if (le >= last || le === value.length) break;
    ls = le + 1;
  }
  return lines;
}

const LINE_MARKS = {
  step: /^(\s*)(\d{1,3}[.)])(\s+)/,
  bullet: /^(\s*)([-•*])(\s+)/,
  title: /^(\s*)(#+)(\s+)/,
};

// La marca de una línea: tipo, sangría, la marca y su largo con los espacios (D-3, D-7)
function lineMark(text) {
  for (const [kind, re] of Object.entries(LINE_MARKS)) {
    const m = re.exec(text);
    if (m) return { kind, indent: m[1].length, mark: m[2], length: m[0].length };
  }
  const indent = /^\s*/.exec(text)[0].length;
  return { kind: null, indent, mark: '', length: indent };
}

const OTHER_INLINE = { '**': '_', '_': '**' };

// Dónde está la marca de cada lado de un tramo, por dentro o justo fuera, saltando las de la
// otra clase; null si no la hay (D-6)
function inlineWrap(value, seg, min, max, mark) {
  const other = OTHER_INLINE[mark];
  let left = null;
  let q = seg.start;
  while (value.startsWith(other, q) && q < seg.end) q += other.length;
  if (value.startsWith(mark, q)) left = q;
  let r = seg.end;
  while (r - other.length >= seg.start && value.slice(r - other.length, r) === other) r -= other.length;
  let right = value.slice(r - mark.length, r) === mark && r - mark.length >= (left ?? seg.start) + (left === null ? 0 : mark.length)
    ? r - mark.length : null;
  if (left === null) {
    q = seg.start;
    while (q - other.length >= min && value.slice(q - other.length, q) === other) q -= other.length;
    if (q - mark.length >= min && value.slice(q - mark.length, q) === mark) left = q - mark.length;
  }
  if (right === null) {
    r = seg.end;
    while (r + other.length <= max && value.startsWith(other, r)) r += other.length;
    if (r + mark.length <= max && value.startsWith(mark, r)) right = r;
  }
  return left !== null && right !== null ? { left, right } : null;
}

// "B" (mark "**") e "I" (mark "_"): rodea o quita las marcas de lo seleccionado, línea a línea,
// con la marca de la línea fuera; sin selección, las dos marcas y el cursor en medio (C-12 a
// C-14, D-6)
function toggleInline({ value, start, end }, mark) {
  const segs = [];
  if (end > start) {
    for (const line of touchedLines(value, start, end)) {
      const content = line.start + lineMark(line.text).length;
      let a = Math.max(start, content);
      let b = Math.min(end, line.end);
      while (a < b && /\s/.test(value[a])) a++;
      while (b > a && /\s/.test(value[b - 1])) b--;
      if (a < b) segs.push({ start: a, end: b, min: content, max: line.end });
    }
  }
  if (!segs.length) {
    const line = touchedLines(value, start, start)[0];
    const p = Math.max(start, line.start + lineMark(line.text).length);
    const next = value.slice(0, p) + mark + mark + value.slice(p);
    return minimalEdit(value, next, p + mark.length, p + mark.length);
  }
  const wraps = segs.map((seg) => inlineWrap(value, seg, seg.min, seg.max, mark));
  const ops = [];
  if (wraps.every(Boolean)) {
    for (const w of wraps) ops.push({ at: w.left, del: mark.length, ins: '' }, { at: w.right, del: mark.length, ins: '' });
  } else {
    segs.forEach((seg, i) => {
      if (!wraps[i]) ops.push({ at: seg.start, del: 0, ins: mark }, { at: seg.end, del: 0, ins: mark });
    });
  }
  ops.sort((x, y) => x.at - y.at);
  const next = applyOps(value, ops);
  return minimalEdit(value, next, mapPos(segs[0].start, ops, true), mapPos(segs[segs.length - 1].end, ops, false));
}

// Pasos de la parte antes de una posición, contados como el detalle (C-1, C-15)
function stepsBefore(value, pos) {
  let count = 0;
  const lines = value.slice(0, pos).split('\n');
  lines.pop();
  for (let i = lines.length - 1; i >= 0; i--) {
    const type = lineKind(lines[i]).type;
    if (type === 'title') break;
    if (type === 'step') count++;
  }
  return count;
}

// "1.", "•" y "Título": pone la marca a cada línea tocada (quitando la otra que tuviera) o la
// quita si todas la tenían; los números siguen a los pasos de su parte (C-15, C-16, D-7)
function toggleLinePrefix({ value, start, end }, kind) {
  let lines = touchedLines(value, start, end);
  if (lines.length > 1) lines = lines.filter((line) => /\S/.test(line.text));
  if (!lines.length) return null;
  const marks = lines.map((line) => lineMark(line.text));
  const remove = marks.every((m) => m.kind === kind);
  let number = stepsBefore(value, lines[0].start) + 1;
  const ops = lines.map((line, i) => {
    const m = marks[i];
    const at = line.start + m.indent;
    const del = m.length - m.indent;
    if (remove) return { at, del, ins: '' };
    const ins = kind === 'step' ? `${number++}. ` : kind === 'bullet' ? (m.kind === 'bullet' ? m.mark : '•') + ' ' : '# ';
    return { at, del, ins };
  });
  const next = applyOps(value, ops);
  return minimalEdit(value, next, mapPos(start, ops, true), mapPos(end, ops, true));
}

// Intro en un paso o una viñeta, con el cursor tras su marca: la línea nueva empieza por la
// marca siguiente (con lo de la derecha detrás); en uno sin texto, quita la marca. En
// cualquier otro caso, null: salto normal (C-20 a C-24, D-8)
function enterEdit({ value, start, end }) {
  if (start !== end) return null;
  const line = touchedLines(value, start, start)[0];
  const m = lineMark(line.text);
  if ((m.kind !== 'step' && m.kind !== 'bullet') || start < line.start + m.length) return null;
  if (!/\S/.test(line.text.slice(m.length))) {
    return minimalEdit(value, value.slice(0, line.start) + value.slice(line.end), line.start, line.start);
  }
  const mark = m.kind === 'step' ? `${parseInt(m.mark, 10) + 1}${m.mark.slice(-1)} ` : m.mark + ' ';
  const head = '\n' + line.text.slice(0, m.indent) + mark;
  const rest = value.slice(start).replace(/^[^\S\n]+/, '');
  const next = value.slice(0, start) + head + rest;
  return minimalEdit(value, next, start + head.length, start + head.length);
}

// --- Receta de una web (036) ---

// Entidades con nombre que se traducen; las demás quedan tal cual (D-10)
const WEB_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú',
  auml: 'ä', euml: 'ë', iuml: 'ï', ouml: 'ö', uuml: 'ü',
  Auml: 'Ä', Euml: 'Ë', Iuml: 'Ï', Ouml: 'Ö', Uuml: 'Ü',
  ntilde: 'ñ', Ntilde: 'Ñ', iexcl: '¡', iquest: '¿', ordm: 'º', ordf: 'ª', deg: '°',
  frac12: '½', frac14: '¼', frac34: '¾', hellip: '…', ndash: '–', mdash: '—',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', times: '×',
};

// Una entidad como su carácter, o tal cual si no se conoce o no es un carácter válido
function webEntity(match, body) {
  if (body[0] !== '#') return WEB_ENTITIES[body] ?? match;
  const hex = /^#x([0-9a-f]+)$/i.exec(body);
  const dec = /^#(\d+)$/.exec(body);
  const code = hex ? parseInt(hex[1], 16) : dec ? parseInt(dec[1], 10) : NaN;
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
}

// Texto de la web sin etiquetas, con las entidades como su carácter (una pasada) y los
// espacios juntos en uno; con max, cortado a max caracteres sin partir un emoji (C-19, D-10)
function cleanWebText(value, max) {
  if (typeof value !== 'string') return '';
  const text = value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-z]+|#\d+|[a-z][a-z0-9]*);/gi, webEntity)
    .replace(/\s+/g, ' ')
    .trim();
  return max === undefined ? text : cutWebText(text, max);
}

// Texto ya limpio cortado a max caracteres sin partir un emoji; sin volver a limpiarlo, que
// borraría como etiqueta lo que era una entidad ("&lt;grande&gt;") (auditoría U-1)
function cutWebText(text, max) {
  return Array.from(text.trim()).slice(0, max).join('').trim();
}

// Sin mayúsculas ni tildes, para comparar palabras de la web
const plainWebText = (text) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const PERSONS_WORDS = 'personas?|racion(?:es)?|comensal(?:es)?|porcion(?:es)?|servings?|serves|people|portions?';
const PERSONS_TEXT = new RegExp(`^(?:(?:para|${PERSONS_WORDS})\\s*:?\\s*)?(\\d{1,2})(?:\\s+(?:${PERSONS_WORDS}))?$`);

// Personas de recipeYield (o de su primer valor): de 1 a 99, o null (C-20, D-11)
function webPersons(value) {
  const first = Array.isArray(value) ? value[0] : value;
  let n = null;
  if (typeof first === 'number') n = first;
  else if (typeof first === 'string') {
    const m = PERSONS_TEXT.exec(plainWebText(cleanWebText(first)));
    if (m) n = Number(m[1]);
  }
  return Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
}

const ISO_DURATION = /^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i;

// Minutos de una duración ISO 8601 ("PT1H30M" → 90), sin redondear; null si no se lee (D-11)
function isoMinutes(value) {
  if (typeof value !== 'string') return null;
  const m = ISO_DURATION.exec(value.trim());
  if (!m || m.slice(1).every((part) => part === undefined)) return null;
  if (/T$/i.test(value.trim())) return null;
  const [days, hours, minutes, seconds] = m.slice(1).map((part) => Number(part || 0));
  return days * 1440 + hours * 60 + minutes + seconds / 60;
}

// Tiempo de la receta: totalTime, o prepTime + cookTime; redondeado, de 1 a 999 o null (C-21)
function webMinutes({ totalTime, prepTime, cookTime }) {
  let total = isoMinutes(totalTime);
  if (total === null) {
    const parts = [isoMinutes(prepTime), isoMinutes(cookTime)].filter((part) => part !== null);
    total = parts.length ? parts.reduce((a, b) => a + b, 0) : null;
  }
  if (total === null) return null;
  const rounded = Math.round(total);
  return rounded >= 1 && rounded <= 999 ? rounded : null;
}

const STEP_NUMBER = /^(?:(?:paso|step)\s*)?\d{1,3}\s*[.):-]\s*/i;

// Un texto de la web sin nada que la app lea como negrita o cursiva (C-24, D-12)
function withoutInlineFormat(text) {
  if (inlineSpans(text).every((span) => !span.bold && !span.italic)) return text;
  return text.replace(/\*\*/g, '*').replace(/_/g, '-');
}

// Pasos de un texto: uno por línea no vacía (también <br>), sin su número inicial (C-22, C-23)
function webTextSteps(text) {
  return text.replace(/<br\s*\/?>/gi, '\n').split(/\r?\n/)
    .map((line) => {
      const clean = cleanWebText(line);
      const rest = clean.replace(STEP_NUMBER, '');
      return withoutInlineFormat(rest || clean);
    })
    .filter(Boolean);
}

const isWebSection = (item) => {
  const type = item['@type'];
  return Array.isArray(item.itemListElement) || type === 'HowToSection' ||
    (Array.isArray(type) && type.includes('HowToSection'));
};

// Partes de recipeInstructions: pasos y secciones con sus partes, sin lo vacío (D-12)
function webInstructionParts(value) {
  if (typeof value === 'string') return webTextSteps(value).map((text) => ({ step: text }));
  if (Array.isArray(value)) return value.flatMap(webInstructionParts);
  if (!value || typeof value !== 'object') return [];
  if (isWebSection(value)) {
    const parts = webInstructionParts(value.itemListElement);
    if (!parts.length) return [];
    const name = withoutInlineFormat(cleanWebText(value.name));
    return name ? [{ section: name, parts }] : parts;
  }
  const text = typeof value.text === 'string' && webTextSteps(value.text).length ? value.text : value.name;
  return typeof text === 'string' ? webTextSteps(text).map((step) => ({ step })) : [];
}

// Preparación como líneas "1. …" y "# sección"; la numeración vuelve a 1 tras cada "#",
// como la cuenta formatBlocks (C-22 a C-25, D-12)
function webSteps(instructions) {
  const lines = [];
  let n = 0;
  const add = (parts) => {
    for (const part of parts) {
      if (part.section) {
        lines.push('# ' + part.section);
        n = 0;
        add(part.parts);
      } else {
        lines.push(`${++n}. ${part.step}`);
      }
    }
  };
  add(webInstructionParts(instructions));
  return lines;
}

// Formas de las unidades en la web (sin mayúsculas, tildes ni punto final) → unidad de la app;
// cada una vale también con "s" o "es" de más (C-28)
const WEB_UNITS = {
  g: 'gr', gr: 'gr', gramo: 'gr', kg: 'kg', kilo: 'kg', kilogramo: 'kg',
  ml: 'ml', mililitro: 'ml', l: 'l', litro: 'l',
  cucharada: 'cda', cda: 'cda', cucharadita: 'cdta', cdta: 'cdta',
  taza: 'taza', vaso: 'vaso', vasito: 'vasito', diente: 'diente', pizca: 'pizca', lata: 'lata',
  bote: 'bote', paquete: 'paquete', sobre: 'sobre', loncha: 'loncha', chorrito: 'chorrito',
  cup: 'taza', tbsp: 'cda', tablespoon: 'cda', tsp: 'cdta', teaspoon: 'cdta',
  clove: 'diente', pinch: 'pizca', can: 'lata',
};
// Unidades que se convierten: factor y unidad de la app (C-29, D-13)
const WEB_CONVERSIONS = { oz: [28.3495, 'gr'], lb: [453.592, 'gr'], 'fl oz': [29.5735, 'ml'] };
// Apellidos de la unidad que se quitan antes del "de" (C-52)
const UNIT_SURNAME = /^(?:soperas?|de postre|de cafe|rasas?|colmadas?|grandes?|pequenas?|medianas?)(?=\s|$)\s*/;

// Unidad de la web por su forma: la de la app, o null (C-28)
function webUnit(word) {
  const plain = plainWebText(word).replace(/\.$/, '');
  for (const form of [plain, plain.replace(/s$/, ''), plain.replace(/es$/, '')]) {
    if (WEB_UNITS[form] || WEB_CONVERSIONS[form]) return form;
  }
  return null;
}

const WEB_NUMBER = /^((?:\d+\s+)?\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?(?:\s*[½⅓¼¾⅔])?|[½⅓¼¾⅔])/;
const WEB_WORD = /^\s*(\p{L}+\.?)(?=[^\p{L}]|$)/u;

// Una línea de recipeIngredient → { nombre, cantidad, unidad }; lo que no se entiende, entero
// al nombre (C-26 a C-31, C-52, D-13). null si la línea queda vacía.
function parseWebIngredient(value) {
  const line = cleanWebText(value).normalize('NFC');
  if (!line) return null;
  const whole = { nombre: cutWebText(line, 200), cantidad: null, unidad: null };
  const number = WEB_NUMBER.exec(line);
  if (!number) return whole;
  let amount = parseAmountText(number[1].replace(/\s*\/\s*/, '/').replace(/\s+/g, ' '));
  let rest = line.slice(number[1].length);
  if (amount === null || /^\s*(?:[-–]|a\s+\d|x(?:\s|\d|$))/i.test(rest) || !/^\s*\p{L}/u.test(rest)) return whole;
  let unit = 'und';
  const word = WEB_WORD.exec(rest);
  let form = word && webUnit(word[1]);
  let used = word ? word[0].length : 0;
  if (word && /^fl\.?$/i.test(word[1])) {
    const next = WEB_WORD.exec(rest.slice(used));
    if (next && webUnit(next[1]) === 'oz') [form, used] = ['fl oz', used + next[0].length];
  }
  if (form) {
    rest = rest.slice(used).trim();
    for (let m; (m = UNIT_SURNAME.exec(plainWebText(rest))) && rest.length > m[0].length;) rest = rest.slice(m[0].length);
    rest = rest.replace(/^de\s+/i, '');
    if (WEB_CONVERSIONS[form]) {
      const [factor, target] = WEB_CONVERSIONS[form];
      amount = Math.round(amount * factor);
      if (!amount) return whole;
      unit = target;
    } else {
      unit = WEB_UNITS[form];
    }
  }
  const nombre = cutWebText(rest, 200);
  return nombre ? { nombre, cantidad: amount, unidad: unit } : whole;
}

// Una palabra igual a otra, o con una "s" o "es" de más o de menos (C-32, C-33)
const sameWordOrPlural = (a, b) => a === b || a === b + 's' || a === b + 'es' || b === a + 's' || b === a + 'es';
const keyWords = (key) => key.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Nombre vuestro de un ingrediente: el vuestro si equivale (solo cambia singular o plural);
// si no, la sugerencia del más largo que está dentro como palabras enteras y seguidas (C-32, C-33, D-13)
function ownIngredientName(name, names) {
  const key = articleKey(name);
  const equal = names.find((own) => {
    const ownKey = articleKey(own);
    return ownKey && sameWordOrPlural(key, ownKey);
  });
  if (equal) return { nombre: equal, sugerencia: null };
  const words = keyWords(key);
  let best = null;
  for (const own of names) {
    const ownWords = keyWords(articleKey(own));
    if (!ownWords.length || (best && own.length <= best.length)) continue;
    const inside = words.some((_, i) => ownWords.every((w, j) => words[i + j] !== undefined && sameWordOrPlural(words[i + j], w)));
    if (inside) best = own;
  }
  return { nombre: name, sugerencia: best };
}

const WEB_LINK_ERROR = 'Escribe un enlace que empiece por http:// o https://'; // C-5
const FILL_LINK_ERROR = 'Escribe en «Referencia» un enlace que empiece por http:// o https://'; // C-7
const WEB_REPLACE_TEXT = '¿Sustituir lo escrito por lo que trae la web? Las notas y tus estrellas no cambian.'; // C-12
const WEB_MAX_ITEMS = 100; // ingredientes y pasos que entran (C-59, D-24)

// El enlace empieza por http:// o https:// y sigue algo (C-5, C-7)
function isWebLink(text) {
  return typeof text === 'string' && /^https?:\/\/\S/i.test(text.trim());
}

// Clave de "enlace igual": sin mayúsculas del dominio, http/https, "www." inicial, barra final
// ni lo que va tras "#"; la ruta y "?…" cuentan. null si no es http/https (Definiciones, C-15)
function linkKey(text) {
  if (typeof text !== 'string') return null;
  const m = /^https?:\/\/([^/?#]*)([^#]*)/i.exec(text.trim());
  if (!m) return null;
  return m[1].toLowerCase().replace(/^www\./, '') + m[2].replace(/\/$/, '');
}

// Receta cargada con el enlace igual en "Referencia": la primera por nombre, o null (C-15, C-54, C-58)
function recipeWithLink(url, recipes) {
  const key = linkKey(url);
  if (!key) return null;
  return [...recipes].sort(recipeByName).find((recipe) => linkKey(recipe.referencia) === key) || null;
}

// "Esta web ya está en la receta «Lentejas»." (C-15)
function webSameLinkText(name) {
  return `Esta web ya está en la receta «${name}».`;
}

// El formulario de receta en bruto tiene escrito nombre, personas, tiempo, algún ingrediente
// (nombre, cantidad o unidad), preparación o alguna casilla de "Por ración": lo que "Rellenar"
// sustituiría (C-11, C-12; 037 C-18)
function formHasWebFields(raw) {
  const written = (value) => Boolean((value || '').trim());
  return written(raw.name) || written(raw.persons) || written(raw.time) || written(raw.recipe)
    || raw.rows.some((row) => !isIngredientRowEmpty(row))
    || [raw.kcal, raw.protein, raw.fat, raw.carbs].some(written);
}

// ----- Nutrición de la web (037-kcal-por-racion D-5) -----

const WEB_KCAL_UNITS = 'kilocalories|calories|calorias|kcals|kcal|cal|kj';
const WEB_MACRO_UNITS = 'gramos|grams|gram|gr|g';
const NO_NUTRITION = { kcal: null, proteinas: null, grasas: null, hidratos: null };

// Un valor de la web como número en su unidad: número JSON, o texto "número [unidad [palabras
// sin cifras]]" sin mayúsculas ni tildes; { value, unit } o null si no se entiende (C-15)
function webNutrientNumber(value, units) {
  if (typeof value === 'number') return Number.isFinite(value) ? { value, unit: '' } : null;
  if (typeof value !== 'string') return null;
  const text = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const pattern = new RegExp(`^\\s*(\\d+(?:[.,]\\d+)?)\\s*(?:(${units})\\.?(?:\\s+[a-z ]+)?)?\\.?\\s*$`);
  const match = text.match(pattern);
  return match ? { value: Number(match[1].replace(',', '.')), unit: match[2] || '' } : null;
}

// kcal enteras de 1 a 9999 (kJ ÷ 4,184; "1,200" son miles salvo en kJ) o null (C-14, C-15)
function webKcal(value) {
  const text = typeof value === 'string' && !/kj/i.test(value) ? value.replace(/(\d),(\d{3})(?!\d)/g, '$1$2') : value;
  const number = webNutrientNumber(text, WEB_KCAL_UNITS);
  if (!number) return null;
  const kcal = Math.round(number.unit === 'kj' ? number.value / 4.184 : number.value);
  return kcal >= 1 && kcal <= 9999 ? kcal : null;
}

// Gramos con un decimal, de 0 a 999, o null (C-14, C-15)
function webMacro(value) {
  const number = webNutrientNumber(value, WEB_MACRO_UNITS);
  if (!number) return null;
  const grams = Number(number.value.toFixed(1));
  return grams >= 0 && grams <= 999 ? grams : null;
}

// servingSize "de 100 g o ml": no es por ración (C-16)
const isPer100 = (size) => typeof size === 'string'
  && /^\s*(?:(?:per|por|cada)\s+)?100\s*(?:g|gr|grams?|gramos|ml|millilit(?:er|re)s?|mililitros)\b/i.test(size);

// Nutrición por ración desde la `nutrition` de la web: { kcal, proteinas, grasas, hidratos, has };
// has: la web la trae, no es "de 100" y se entiende algún valor (C-13 a C-17)
function webNutrition(nutrition) {
  const item = Array.isArray(nutrition) ? nutrition[0] : nutrition;
  if (!item || typeof item !== 'object' || isPer100(item.servingSize)) return { ...NO_NUTRITION, has: false };
  const values = {
    kcal: webKcal(item.calories),
    proteinas: webMacro(item.proteinContent),
    grasas: webMacro(item.fatContent),
    hidratos: webMacro(item.carbohydrateContent),
  };
  const has = Object.values(values).some((value) => value !== null);
  return has ? { ...values, has } : { ...NO_NUTRITION, has };
}

// Qué ponen "Desde una web" y "Sustituir" en "Por ración": las cuatro si la web trae nutrición
// (aunque alguna quede vacía), o null para dejarlas como estaban (C-19, D-10)
function webNutritionFields(fields) {
  return fields.has.nutricion ? { ...fields.nutricion } : null;
}

// Textos de una propiedad de la web: texto (también separado por comas) o lista de textos
function webTextList(value) {
  const items = Array.isArray(value) ? value : [value];
  return items.filter((item) => typeof item === 'string').flatMap((item) => item.split(','))
    .map((item) => cleanWebText(item)).filter(Boolean);
}

// Etiquetas del formulario más las de recipeCategory y recipeCuisine, en ese orden: con la
// forma usada, sin repetidas, hasta 10 y sin las de más de 30 caracteres; keywords, nunca (C-36)
function webTags(recipe, { used, tags }) {
  let result = tags;
  for (const tag of [...webTextList(recipe.recipeCategory), ...webTextList(recipe.recipeCuisine)]) {
    if (Array.from(cleanIngredientName(tag)).length > MAX_TAG_LENGTH || result.length >= MAX_TAGS) continue;
    result = addTag(result, tag, used).tags;
  }
  return result;
}

// Los 100 primeros pasos (líneas "n. …"; las "# …" no cuentan) sin las secciones que quedan
// vacías al final, y si había más (D-24)
function firstWebSteps(lines) {
  const kept = [];
  let steps = 0;
  for (const line of lines) {
    if (!line.startsWith('# ')) steps++;
    if (steps > WEB_MAX_ITEMS) break;
    kept.push(line);
  }
  while (kept.length && kept[kept.length - 1].startsWith('# ')) kept.pop();
  return { lines: kept, over: steps > WEB_MAX_ITEMS };
}

// Campos del formulario de receta desde la receta de la web, o null si no tiene nombre o
// ningún ingrediente. has: qué propiedades trae (C-13); over: si había más de 100 (C-59).
// names: los nombres vuestros (C-32); usedTags y tags: los de C-36
function webRecipeFields(recipe, { names, usedTags, tags }) {
  if (!recipe || typeof recipe !== 'object') return null;
  const nombre = cleanWebText(recipe.name, 200);
  const lines = Array.isArray(recipe.recipeIngredient) ? recipe.recipeIngredient : [recipe.recipeIngredient];
  const parsed = lines.map(parseWebIngredient).filter(Boolean);
  if (!nombre || !parsed.length) return null;
  const ingredientes = parsed.slice(0, WEB_MAX_ITEMS).map((item) => {
    const own = ownIngredientName(item.nombre, names);
    return { nombre: own.nombre, cantidad: item.cantidad, unidad: item.unidad, sugerencia: own.sugerencia };
  });
  const steps = firstWebSteps(webSteps(recipe.recipeInstructions));
  const has = (key) => recipe[key] !== undefined && recipe[key] !== null;
  const { has: hasNutrition, ...nutricion } = webNutrition(recipe.nutrition); // 037 C-13, C-20
  return {
    nombre,
    personas: webPersons(recipe.recipeYield),
    tiempo: webMinutes(recipe),
    ingredientes,
    preparacion: steps.lines.join('\n'),
    etiquetas: webTags(recipe, { used: usedTags, tags }),
    nutricion,
    has: {
      personas: has('recipeYield'), tiempo: ['totalTime', 'prepTime', 'cookTime'].some(has),
      preparacion: has('recipeInstructions'), nutricion: hasNutrition,
    },
    over: { ingredients: parsed.length > WEB_MAX_ITEMS, steps: steps.over },
  };
}

// Aviso de C-59 antes de rellenar, o null si todo entra
function webOverText(over) {
  const parts = [over.ingredients && 'más de 100 ingredientes', over.steps && 'más de 100 pasos'].filter(Boolean);
  return parts.length ? `La web trae ${parts.join(' y ')}; solo entran los 100 primeros.` : null;
}

const WEB_NO_RECIPE_TEXT = 'Esta web no trae la receta en un formato que la app entienda.';
const WEB_LATE_TEXT = 'La web no ha respondido. Prueba otra vez o cópiala a mano.';

// Mensaje de lo que devuelve la función (D-16): { text, copy } (copy: "Copiar a mano" en la
// ventana) o null si llegó una receta que se entiende. outcome: { timedOut } | { error } | { data };
// place: 'dialog' (ventana) o 'form' (formulario) (C-38, C-40, C-42)
function webRecipeMessage(outcome, place) {
  const inDialog = place === 'dialog';
  const message = (text, copy) => ({ text, copy: inDialog && copy });
  if (outcome.timedOut || outcome.data?.error === 'no_responde') return message(WEB_LATE_TEXT, true);
  if (outcome.error) {
    const { name, context } = outcome.error;
    if (name === 'FunctionsFetchError') return message('No hay conexión con el servidor. Revisa tu conexión a internet.', false);
    if (name === 'FunctionsHttpError' && context?.status === 401) {
      return message('Tu sesión ha caducado o no tienes permiso. Cierra sesión y vuelve a entrar.', false);
    }
    return message('Ha ocurrido un error inesperado. Inténtalo de nuevo.', false);
  }
  const usable = webRecipeFields(outcome.data?.receta, { names: [], usedTags: [], tags: [] });
  if (usable) return null;
  return message(inDialog ? WEB_NO_RECIPE_TEXT + ' Puedes copiarla a mano.' : WEB_NO_RECIPE_TEXT, true);
}

// ===== Modo cocina (038-modo-cocina) =====

const COOKING_KEY = 'cooking'; // qué se cocina, su copia, lo tachado y el último toque (D-1)
const COOK_SCALE_KEY = 'cook-scale'; // la letra, aparte: sobrevive a ✕ y al cierre de sesión (D-1)
const COOKING_FORMAT = 1;
const COOKING_MAX_AGE_MS = 12 * 3600 * 1000; // C-11
const COOK_SCALE = { min: 1, max: 2.2, step: 0.2, initial: 1.4 }; // C-5
const DISH_GONE_MESSAGE = 'Este plato ya no existe; puede que lo haya borrado la otra persona.'; // C-13

const hasText = (value) => typeof value === 'string' && value.trim() !== '';

// Sale «Cocinar»: receta con ingredientes o preparación; plato con ingredientes o receta (C-1, C-2)
function canCook(source) {
  return Boolean(source?.ingredientes?.length) || hasText(source?.preparacion) || hasText(source?.receta);
}

// Lo que enseña el modo cocina desde una receta (C-3)
function cookingFromRecipe(recipe) {
  return {
    name: recipe.nombre, persons: savedPersons(recipe.personas),
    ingredients: (recipe.ingredientes || []).map(formatIngredient),
    preparation: recipe.preparacion || '', notes: recipe.notas || '', recipe: '',
  };
}

// Desde un plato: sus personas e ingredientes guardados, no los de su receta (C-3, C-4)
function cookingFromDish(dish) {
  return {
    name: dish.nombre, persons: savedPersons(dish.personas),
    ingredients: (dish.ingredientes || []).map(formatIngredient),
    preparation: '', notes: '', recipe: dish.receta || '',
  };
}

// Bloques tachables de un texto con formato: pasos, viñetas y cada línea no vacía de texto
// (lines); los subtítulos no se tachan (C-6, D-5)
// Línea tachable con su clave: sección, texto y orden entre las iguales (D-2)
function cookKeyer(section) {
  const seen = new Map();
  return (line) => {
    const t = line.trim();
    const n = (seen.get(t) || 0) + 1;
    seen.set(t, n);
    return { text: t, key: JSON.stringify([section, t, n]) };
  };
}

function cookBlocks(text, section) {
  const keyed = cookKeyer(section);
  const blocks = [];
  for (const block of formatBlocks(text)) {
    if (block.type === 'title') blocks.push({ type: 'title', text: block.text });
    else if (block.type === 'text') {
      const lines = block.lines.filter(hasText);
      if (lines.length) blocks.push({ type: 'lines', items: lines.map(keyed) });
    } else {
      const items = block.items.filter(hasText).map(keyed);
      if (!items.length) continue;
      blocks.push(block.type === 'steps' ? { type: 'steps', start: block.start, items } : { type: 'bullets', items });
    }
  }
  return blocks;
}

// Secciones del modo cocina, en orden y sin las vacías; las notas, sin tachar (C-3, C-6)
function cookingSections(content) {
  const sections = [];
  const ingredients = content.ingredients.filter(hasText);
  if (ingredients.length) {
    sections.push({ id: 'ingredients', title: 'Ingredientes', blocks: [{ type: 'lines', items: ingredients.map(cookKeyer('ingredients')) }] });
  }
  for (const [id, title] of [['preparation', 'Preparación'], ['recipe', 'Receta']]) {
    if (!hasText(content[id])) continue;
    const blocks = cookBlocks(content[id], id);
    if (blocks.length) sections.push({ id, title, blocks });
  }
  if (hasText(content.notes)) sections.push({ id: 'notes', title: 'Notas o variaciones', text: content.notes });
  return sections;
}

// Tacha la línea o la vuelve a normal (C-6)
function toggleStruck(struck, key) {
  return struck.includes(key) ? struck.filter((k) => k !== key) : [...struck, key];
}

// Lo tachado que sigue tras un cambio: las líneas con el mismo texto (C-12, D-2)
function keptStruck(struck, sections) {
  const keys = new Set(sections.flatMap((s) => (s.blocks || []).flatMap((b) => (b.items || []).map((i) => i.key))));
  return [...new Set(struck)].filter((k) => keys.has(k));
}

// La escala en su rejilla (1; 1,2; …; 2,2), sin errores de coma flotante
function snapCookScale(value) {
  const steps = Math.round((value - COOK_SCALE.min) / COOK_SCALE.step - 1e-9);
  return Math.round((COOK_SCALE.min + steps * COOK_SCALE.step) * 10) / 10;
}

// «A+» (direction 1) o «A−» (-1): un paso, sin salir de los límites (C-5)
function nextCookScale(scale, direction) {
  const next = snapCookScale(scale + direction * COOK_SCALE.step);
  return Math.min(COOK_SCALE.max, Math.max(COOK_SCALE.min, next));
}

// Qué botones se pueden pulsar: desactivado el del límite (C-5)
function cookScaleButtons(scale) {
  return { smaller: scale > COOK_SCALE.min, bigger: scale < COOK_SCALE.max };
}

// La letra guardada; sin ella o rara, 1,4 (C-5)
function storedCookScale(text) {
  const value = text === null || text === '' ? NaN : Number(text);
  if (!Number.isFinite(value) || value < COOK_SCALE.min || value > COOK_SCALE.max) return COOK_SCALE.initial;
  return snapCookScale(value);
}

// Lo que se guarda en el dispositivo (D-1); los temporizadores, solo si hay (039 D-1)
function buildCooking({ source, content, struck, touchedAt, timers }) {
  const saved = { format: COOKING_FORMAT, source, content, struck, touchedAt };
  if (timers?.length) saved.timers = timers;
  return saved;
}

const isCookSource = (s) => (s?.type === 'recipe' && hasText(s.id))
  || (s?.type === 'dish' && hasText(s.mealId) && Number.isInteger(s.index) && s.index >= 0);

// Si a y b son lo mismo: la misma receta, o el mismo plato (comida y posición)
const sameCookSource = (a, b) => a.type === b.type
  && (a.type === 'recipe' ? a.id === b.id : a.mealId === b.mealId && a.index === b.index);

// Qué guardar al poner al día con content (C-12, C-17): si lo guardado (stored, ya leído) es
// de lo mismo y tiene un toque más reciente de otra pestaña, se parte de lo suyo; si no, de
// mine. Lo tachado que sigue, con el mismo texto (D-2); la fuente, la de esta pestaña
function updatedCooking(mine, stored, content) {
  const base = stored && sameCookSource(stored.source, mine.source) && stored.touchedAt > mine.touchedAt ? stored : mine;
  return buildCooking({
    source: mine.source, content, struck: keptStruck(base.struck, cookingSections(content)), touchedAt: base.touchedAt,
    timers: base.timers, // 039 C-15, C-16: siguen aunque cambie su paso; los de la última pestaña tocada
  });
}

// La copia, si tiene la forma de cookingFromRecipe/cookingFromDish; si no, null
function cleanCookingContent(c) {
  if (!c || typeof c !== 'object' || typeof c.name !== 'string') return null;
  if (!Array.isArray(c.ingredients) || !c.ingredients.every((i) => typeof i === 'string')) return null;
  if (!['preparation', 'notes', 'recipe'].every((k) => typeof c[k] === 'string')) return null;
  return { name: c.name, persons: savedPersons(c.persons), ingredients: c.ingredients, preparation: c.preparation, notes: c.notes, recipe: c.recipe };
}

// Lo guardado, si sigue valiendo: menos de 12 h desde el último toque; si no, null (C-11, D-1)
function parseCooking(text, now) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object' || value.format !== COOKING_FORMAT) return null;
  if (!isCookSource(value.source) || !Array.isArray(value.struck) || !Number.isFinite(value.touchedAt)) return null;
  if (now - value.touchedAt >= COOKING_MAX_AGE_MS) return null;
  const content = cleanCookingContent(value.content);
  if (!content) return null;
  return buildCooking({
    source: value.source, content, struck: value.struck.filter((k) => typeof k === 'string'), touchedAt: value.touchedAt,
    timers: Array.isArray(value.timers) ? value.timers.filter(isTimer) : [], // 039 C-12: sin el campo (v6.6), ninguno
  });
}

// ===== Temporizadores del modo cocina (039-temporizadores) =====

const TIMER_MAX_SECONDS = 12 * 3600; // D-5: como el olvido del modo cocina
const TIME_UNITS = [[/^h/, 3600], [/^m/, 60], [/^s/, 1]];
const TIME_NUM = String.raw`\d+(?:[.,]\d+)?`;
const TIME_H = 'horas|hora|hrs|hr|h';
const TIME_M = 'minutos|minuto|mins|min';
const TIME_S = 'segundos|segundo|segs|seg|s';
const TIME_UNIT = `${TIME_H}|${TIME_M}|${TIME_S}`;
const TIME_START = String.raw`(?<![\p{L}\d])(?<!\d[.,])`;
const TIME_END = String.raw`(?![\p{L}\d])`;
// Formas de un tiempo, de la más larga a la más corta; cada una da sus segundos (C-1)
const TIME_FORMS = [
  [String.raw`(${TIME_NUM})\s*(?:${TIME_H})\s*(?:y\s+)?(\d+)\s*(?:${TIME_M})`, (m) => num(m[1]) * 3600 + num(m[2]) * 60],
  [String.raw`(${TIME_NUM})\s*(?:${TIME_H})\s+y\s+media`, (m) => num(m[1]) * 3600 + 1800],
  [String.raw`hora\s+y\s+media`, () => 5400],
  [String.raw`media\s+hora`, () => 1800],
  [String.raw`(${TIME_NUM})(?:\s*[-–]\s*|\s+a\s+)(${TIME_NUM})\s*(${TIME_UNIT})`, (m) => Math.min(num(m[1]), num(m[2])) * unitSeconds(m[3]),
    (m) => ` (${m[1]}-${m[2]})`], // D-6: el rango cuenta el menor y lo dice
  [String.raw`(${TIME_NUM})\s*(${TIME_UNIT})`, (m) => num(m[1]) * unitSeconds(m[2])],
].map(([source, seconds, extra]) => ({ regex: new RegExp(TIME_START + '(?:' + source + ')' + TIME_END, 'iuy'), seconds, extra }));

const num = (text) => Number(text.replace(',', '.'));
const unitSeconds = (unit) => TIME_UNITS.find(([start]) => start.test(unit.toLowerCase()))[1];

// "1 h 30 min", "20 min", "30 s" (C-1)
function durationLabel(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h && `${h} h`, m && `${m} min`, s && `${s} s`].filter(Boolean).join(' ');
}

// Dónde empieza el nombre: tras la última . , ; : antes del tiempo que no está entre cifras (C-5)
function timerNameStart(text, start) {
  for (let i = start - 1; i >= 0; i--) {
    if ('.,;:'.includes(text[i]) && !(/\d/.test(text[i - 1] || '') && /\d/.test(text[i + 1] || ''))) return i + 1;
  }
  return 0;
}

// Los tiempos de una línea de la preparación o de la receta, en su orden: segundos, texto
// del botón sin ⏱ y nombre; sin marcas de formato (C-1, C-2, C-5)
function cookLineTimes(line) {
  const text = inlineSpans(line).map((span) => span.text).join('');
  const times = [];
  let i = 0;
  while (i < text.length) {
    let match = null;
    let form = null;
    for (const f of TIME_FORMS) {
      f.regex.lastIndex = i;
      match = f.regex.exec(text);
      if (match) {
        form = f;
        break;
      }
    }
    if (!match) {
      i++;
      continue;
    }
    const end = i + match[0].length;
    const seconds = Math.round(form.seconds(match));
    if (seconds > 0 && seconds < TIMER_MAX_SECONDS) {
      const label = durationLabel(seconds) + (form.extra ? form.extra(match) : '');
      times.push({ seconds, label, name: text.slice(timerNameStart(text, i), end).trim() });
    }
    i = end;
  }
  return times;
}

// "17:59" o "1:29:59", redondeado hacia arriba (C-4)
function timerClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

// Un temporizador guardado: su línea (key) y su tiempo en ella (n), nombre, duración y la
// hora de fin (en marcha) o lo que falta (en pausa) (D-1, D-2)
function isTimer(t) {
  return Boolean(t) && typeof t === 'object' && typeof t.key === 'string' && Number.isInteger(t.n) && t.n >= 0
    && typeof t.name === 'string' && Number.isInteger(t.seconds) && t.seconds > 0
    && (Number.isFinite(t.endsAt) ? t.left === null : t.endsAt === null && Number.isFinite(t.left) && t.left >= 0);
}

const sameTimer = (a, b) => a.key === b.key && a.n === b.n;

function findTimer(timers, which) {
  return timers.find((t) => sameTimer(t, which));
}

// Empieza uno al final; si ya está, no se crea otro (C-4, C-6, C-8)
function startTimer(timers, { key, n, name, seconds }, now) {
  if (findTimer(timers, { key, n })) return timers;
  return [...timers, { key, n, name, seconds, endsAt: now + seconds * 1000, left: null }];
}

const timerLeft = (t, now) => (t.endsAt === null ? t.left : t.endsAt - now);
const changeTimer = (timers, which, change) => timers.map((t) => (sameTimer(t, which) ? { ...t, ...change(t) } : t));

// Pausar, seguir y +1 min (C-7)
function pauseTimer(timers, which, now) {
  return changeTimer(timers, which, (t) => (t.endsAt === null ? {} : { endsAt: null, left: Math.max(0, t.endsAt - now) }));
}

function resumeTimer(timers, which, now) {
  return changeTimer(timers, which, (t) => (t.endsAt === null ? { endsAt: now + t.left, left: null } : {}));
}

function addTimerMinute(timers, which, now) {
  return changeTimer(timers, which, (t) => (t.endsAt === null ? { left: t.left + 60000 } : { endsAt: Math.max(t.endsAt, now) + 60000 }));
}

function removeTimer(timers, which) {
  return timers.filter((t) => !sameTimer(t, which));
}

// 'running', 'paused' o 'done' (C-7, C-9)
function timerState(t, now) {
  if (t.endsAt === null) return 'paused';
  return t.endsAt <= now ? 'done' : 'running';
}

// "⏱ 17:59", "⏸ 4:10" o "⏱ ¡Tiempo!" (C-4, C-7, C-9)
function timerBadge(t, now) {
  const state = timerState(t, now);
  if (state === 'done') return '⏱ ¡Tiempo!';
  return `${state === 'paused' ? '⏸' : '⏱'} ${timerClock(timerLeft(t, now))}`;
}

// El botón de un tiempo: libre, «⏱ 18 min»; con su temporizador, lo que dice la franja (C-1, C-4)
function timerButtonText(time, timer, now) {
  return timer ? timerBadge(timer, now) : `⏱ ${time.label}`;
}

// La franja: «⏱ 17:42 deja cocer 18 minutos» (C-4, C-9)
function timerStripText(t, now) {
  return `${timerBadge(t, now)} ${t.name}`;
}

// El menú: «deja cocer 18 minutos · 17:42» (C-7)
function timerMenuTitle(t, now) {
  return `${t.name} · ${timerClock(timerLeft(t, now))}`;
}

// «Terminó hace 3 min», en minutos enteros desde 1 (C-11)
function timerAgoText(t, now) {
  if (timerState(t, now) !== 'done') return '';
  const minutes = Math.floor((now - t.endsAt) / 60000);
  return minutes >= 1 ? `Terminó hace ${minutes} min` : '';
}

// ✕ o Escape con temporizadores (C-13)
const COOK_TIMERS_EXIT_TEXT = '¿Salir? Se quitarán los temporizadores.';

// Si alguno ha acabado: un solo pitido para todos (C-9)
function timersSounding(timers, now) {
  return timers.some((t) => timerState(t, now) === 'done');
}

if (typeof module !== 'undefined') {
  module.exports = {
    MEAL_TYPES, UNITS, UNIT_PLURALS, INGREDIENT_UNITS, ARTICLE_UNITS,
    toISODate, fromISODate, addDays, weekStart, isSameDay, formatDate, longDate,
    visibleRange, movePeriod, periodTitle, monthGrid, weekDays, initialFormDate,
    initialPanelYear, panelArrows, monthPanel, chooseMonth,
    mealKey, dishNames, dishTitle, formatIngredient, safeLink, deleteConfirmText,
    formDishLayout, isIngredientRowEmpty, dishHasData, validateDish, validateMealForm,
    personsFromField, savedPersons, personsText,
    flattenLineBreaks, cleanIngredientName, checkAmount, formatQuantity,
    parseAmountText, formatAmount, amountFieldText, amountFromField, pickedAmountFields,
    keysDefined, backendFor, configMessage, loginInputError, isNetworkError, translateLoginError,
    translateError, syncStatusAction, isOtherMeal, wasDeleted,
    duplicateMessage, saveErrorMessage,
    RECOVERY_SENT_MESSAGE, recoveryInputError, translateRecoveryError,
    LINK_EXPIRED_MESSAGE, PASSWORD_CHANGED_MESSAGE, SESSION_CLOSED_MESSAGE, MIN_PASSWORD_LENGTH,
    newPasswordError, isSessionGone, translatePasswordError,
    readAuthLink, urlWithoutAuthData, recoveryRedirect, startScreen, authEventScreen,
    PEER_REFRESH_MS, PEER_MAX_AGE_MS, PEER_CHECK_MS, PEER_LEAVE_GRACE_MS,
    sameSlot, activePeers, updatePeers, hasMatch, formMessage, needsReply,
    MATCH_MESSAGE, SAVED_ELSEWHERE_MESSAGE, matchNotice, saveOutcome, savedSince, leavesSlot,
    MAX_ARTICLE_NAME, MAX_SUGGESTIONS, validateArticleForm, articleKey, compareArticles,
    shoppingLists, suggestions, matchesTyped, ingredientSuggestions, moveMark, keptMark,
    findEquivalent, articleExistsMessage, articleDeleteText, finishConfirmText, addOutcome,
    articleErrorMessage, articleSaveErrorMessage, ARTICLE_UNEXPECTED_MESSAGE, ARTICLE_GONE_MESSAGE,
    ARTICLE_CHANGED_MESSAGE, NO_STRUCK_MESSAGE, openingScreen,
    userInitial, isSidebarCollapsed, shortWeekDate, needsShortWeekDates,
    PERIOD_ORDER_MESSAGE, PERIOD_DATES_MESSAGE, UNIT_KINDS, defaultPeriod, compareMoments,
    periodError, isCurrentLoad, mealsInPeriod, isPurchaseIngredient, roundQuantity, combineAmounts,
    periodLines, lineOptions, existingArticleChoice,
    NO_INGREDIENTS_MESSAGE, LINE_TOO_LONG_MESSAGE, SAVED_LINE_TEXT, ADD_RETRIES,
    mergeChoices, linesInView, recalcReview, addCount, addButtonText, reviewView, addChanges,
    ingredientsErrorMessage, typedAmount, typedLines, hasAmountField, amountFill, typedEntry, isTouched, amountNotice, typedErrors, choiceAfterTyping,
    etagVersion, commonVersion, isSavedCurrent, isAppPage, CONNECTION_TIMEOUT, APP_FILES,
    SAME_VERSION_SECONDS, missingFiles,
    COPY_KEY, COPY_FORMAT, copyRange, buildCopy, parseCopy, isOutsideCopy, hasCopyGap,
    cleanMealNames, copyMealNames,
    WEEKDAY_NAMES, MONTH_ABBR, copyNoticeText, authStorageKey, storedSessionEmail, opensInCopy,
    retryOutcome, logOutOutcome,
    STRIKE_QUEUE_KEY, STRIKE_QUEUE_FORMAT, buildStrikeQueue, parseStrikeQueue,
    toggleQueuedStrike, removeQueuedStrike, applyStrikeQueue, withUnsentCount, conflictNoticeText,
    queuedStrikeOutcome, isStillQueued, settleStrikeQueue, strikeSendFailure, needsQueueRetry,
    SEARCH_PAGE_SIZE, MAX_SEARCH_LENGTH, SEARCH_LOADING_TEXT, SEARCH_NO_ARTICLES_TEXT,
    SEARCH_NO_MEALS_TEXT, SEARCH_OFFLINE_TEXT, SEARCH_RECIPE_TEXT, searchKey, matchesWord,
    shoppingResults, searchMealDate, mealResult, compareNearToday, localMealResults,
    searchErrorMessage,
    LONG_PRESS_MS, TOUCH_SLOP_PX, MOUSE_DRAG_PX, DRAG_VIBRATE_MS, EDGE_SCROLL_BAND_PX,
    EDGE_SCROLL_MIN_SPEED, EDGE_SCROLL_MAX_SPEED, MOVE_CHANGED_MESSAGE, MOVE_UNCONFIRMED_MESSAGE,
    mealGroup, canDropMeal, movesBeyond, edgeScrollStep, moveParams, moveOutcome, moveErrorMessage, moveUnconfirmed,
    RECIPE_ORDERS, RECIPE_TIME_LIMITS, recipeAverage, averageText, recipeLine, usedTags, filterRecipes,
    nutritionValueText, nutritionText, KCAL_ERROR, MACRO_ERRORS,
    keptTags, sortRecipes, storedRecipeOrder, userLabel,
    MAX_TAG_LENGTH, MAX_TAGS, TAGS_LIMIT_MESSAGE, TIME_ERROR, RECIPE_NAME_ERROR,
    RECIPE_CHANGED_MESSAGE, RECIPE_GONE_MESSAGE, NO_COPY_RECIPES_TEXT, SEARCH_NO_RECIPES_TEXT,
    cleanTag, addTag, tagSuggestions, timeFromField, validateRecipeForm, recipeFromDish,
    recipeSearchResults, copyRecipes, recipeSaveOutcome, recipeErrorMessage,
    recipeFacts, starsText, ratingsText, myStars, nextStars, recipeDeleteText, storedSessionUserId,
    sameNameRecipe, recipeExistsText, recipeSavedText, recipeLinkFailedText,
    NOTICE_TYPES, noticeDuration, timerMayHide,
    TAGS_EMPTY_TEXT, TAG_NAME_ERROR, TAG_GONE_MESSAGE, tagGroups, recipeCountText, tagRowText,
    tagRenameAction, mergeTargets, tagMergeText, tagDeleteText, tagChangeOutcome, tagDoneText,
    recipeSuggestions, dishFromRecipe, dishHasMoreThanName, replaceDishText,
    keptRecipeLink, recipeLinkText, linkedDishes, linkedRecipe,
    scaledAmount,
    MONTH_SHORT, MONTH_NAMES, shortDate, madeInfo, madeText, cleanRecipeCounts, copyRecipeCounts,
    plannerSlots, plannedText,
    NEWS, TOUR_PLACES, TOUR_TEXTS, compareVersions, newsDesignKey, newsOnEntry, newsMarkOnClose, newsTitle,
    tourSteps, tourCounter, tourMealDates, bubblePosition, tourKeyAction,
    formatBlocks, inlineSpans, minimalEdit, toggleInline, toggleLinePrefix, enterEdit,
    cleanWebText, webPersons, isoMinutes, webMinutes, webSteps, parseWebIngredient, ownIngredientName,
    WEB_LINK_ERROR, FILL_LINK_ERROR, WEB_REPLACE_TEXT, isWebLink, linkKey, recipeWithLink, webSameLinkText,
    formHasWebFields, webTags, webRecipeFields, webNutrition, webNutritionFields, webOverText, webRecipeMessage,
    COOKING_KEY, COOK_SCALE_KEY, COOKING_FORMAT, COOKING_MAX_AGE_MS, COOK_SCALE, DISH_GONE_MESSAGE, RECIPE_GONE_MESSAGE,
    canCook, cookingFromRecipe, cookingFromDish, cookingSections, toggleStruck, keptStruck,
    nextCookScale, cookScaleButtons, storedCookScale, buildCooking, parseCooking, updatedCooking,
    cookLineTimes, timerClock, startTimer, pauseTimer, resumeTimer, addTimerMinute, removeTimer, findTimer,
    timerState, timerBadge, timerButtonText, timerStripText, timerMenuTitle, timerAgoText, timersSounding, COOK_TIMERS_EXIT_TEXT,
  };
}
