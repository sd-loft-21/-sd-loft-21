// SD LOFT. Открытка и список покупок формируются только в браузере гостя.
(function () {
  'use strict';
  const get = name => document.getElementById('plan-' + name);
  if (!get('invite') || !get('food')) return;

  // Подготовленные при сборке QR ведут только на карты или страницу зала.
  const matrices = {"B_gis": [53, "/psRC99j/BPXUiXRkG6P4b98VLt1op4+19XbrEi/qCYuwX3IRthxB/qqqqqqr+AY0pGtqACL7Xz56h/PrelNdFtL14UY1xY8Q8G8XLRqpjRz15wLodzqar/WQTb2jdKNdUdYaSZyy42CcLaCOeDLPMDiWb10VUcE+V3yyAxbkl+0iP8nPq/SlivaTLrzgllkXl8p6WF9YP1ygqopFIv7D+Vp/sov9cY0VFL1Rda82uuc6qeRHe8YUBG6/ZKP5MT5DCh18a+5VQnqfh+fiS+0cXuWguPf8sDn3nsepmPdnvGdzfTpwBm515pmTL0qqq4yIYp748YiJrHJ/9xfa2MFGZ+daDGfoxM6KfJY3u/6OXEnDEg+vdU3s/TBVTnCwGfkU+8gESQPz+sR+QBl5EcBlFP7gj6yKuowQBNRJz8Zuv5x/4lvldAMIfT7iq6R7SEEqVUEHSY3cyc/65/dmPaJAA=="], "B_page": [33, "/gxdP8Ej5xBuqzlLt15Tdduu0lLsFZxRB/qqqv4BhkoAvm9CviZBH5tkwmsixAJTxer7Ajjdwv5rrN0o2Y36qXrcKwJR2MLVbLtjiXCGgKlvi88zSTnXorkJpi9mOlUzsj/Ni6dQ+ABeWUV/i0pq0FgQ0fuoYi/F1tymfuvxpsEECUjc/tpp9QA="], "B_reviews": [33, "/h+fP8EXgBBuvWGLt1Z4BduvUbrsF39lB/qqqv4BhgkAvk94vjBkXpvayHKixypAxdq8lADTbX7fvDnRC8zjvTnkGmLC2IidX7tgknsm2JlR4/r3T5Ddxbvvpu4XIvV5ShmkuylC/IBvLUV/m3Lq0FDT8cuvky/d1n3+XusBmtkEuW6U/o5AlQA="], "B_yandex": [29, "/o8r/BHLUG65Ert045Xbo5ouwUNRB/qqr+ALhACjdbEpqAbY7/Ok+jm3Sot3bbDgJw+M+ITULDaFMHatTwsGR9nw7fwyQZc0DzJo/QBLVHf7ByowRLESum1f3dJEp26/0icECDKP6QDQgA=="], "T_gis": [49, "/loHO7y/wSS6rBvQbobSITRrt0zcpmYl26IlvnyC7BbRcb8xB/qqqqqq/gD2BHBpAJa0m/8o0DqaWAIigH3l+jU+KzODkYWhRyliatv+4arNP8ANDif9oSPevyrLxRUmZjpqu9C4NHoQVD9flCzUyfiszOq9q1T8vVtjeewKhcBebRYNiIJv/qYvwuPqkebUcp0ZCuAyruqo3GTxGrDFt+/g+wb+vpCYq7nOjvzWigvreA647Sp5xnm/+YsxvqPdzVrBhv+hGwp8mmy566Ii2F2XNHnyiiani2o8xRUyikv7w0pDPSFJCxkfFZtkKZrhd6iRIEPilj/n2viAVScY5UZ/gnapEuuwV/rEmVHrpQg/st+d10FW4uRG6D3WgtGnBHxC70C4/pYO8RCtgA=="], "T_page": [33, "/pbGP8FzWhBus4VLt0p3pdut3GLsEB6pB/qqqv4AW0MAn7rBy6au+IcygWHr7LGnZm4nRQ4EDZPIICtM8KmyiVStq8UJ/FwRrzVVqF/d/hQARfZxSh1FzuA4YinpfscJXrL25ySL/YBm90W/vHdqkFYtUeuqLJ+N1McenulUy3cE1EI//oHrvAA="], "T_yandex": [41, "/myoT7/BGZcJUG6kYaSLt1j1PfXbrHGU2uwW7HTRB/qqqqr+AU18MgC+WHvcvmhhiIf9sYfjFqQRMBfnPYp25Tf4ZASNfnXV3jnZWUGL6HxjaUf/UUxTTL21Md7cgzCOmgkWTeUFluQQ2vi0L9FrTf5vFDHr8OBhDBCaLi1i5BRMOZvXvpCzA40iF6syhzqd4pSl0HWiazz95ppAOFOREaIJctmfkobc+4BPDfxF/4UqpOsQVxAlMZupE2NPrdfM6X6O6hOxUeEE4+olmv6ma2U8AA=="]};
  const rooms=document.getElementById('data')._sd.rooms;
  const places=Object.fromEntries(Object.entries(rooms).map(([k,v])=>[k,[v.name,'ул. '+v.addr,v.slug]]));
  const green = '#211f1c', clay = '#8a4433', cream = '#f8f5ef';
  const arch = Array.from(document.querySelectorAll('#top .monogram path'), path=>path.getAttribute('d')).join(' ');
  const card = get('preview'), ctx = card.getContext('2d');
  const date = get('date'), time = get('time'), place = get('place'), link = get('link');
  const downloadStatus = get('download-status');
  const mosDate = new Intl.DateTimeFormat('sv-SE', {
    year:'numeric', month:'2-digit', day:'2-digit', timeZone:'Europe/Moscow'
  });
  const printDate = new Intl.DateTimeFormat('ru-RU', {
    day:'numeric', month:'long', year:'numeric', timeZone:'UTC'
  });
  function minDate() {
    date.min = mosDate.format(new Date());
  }
  function selectedName(select) {
    return select.options[select.selectedIndex].text;
  }
  function qr(key) {
    const [n, data] = matrices[key];
    const bytes = atob(data), unit = Math.floor(366 / (n + 8));
    const offsetX = Math.floor(540 - n * unit / 2);
    const offsetY = Math.floor(1030 - n * unit / 2);
    ctx.fillStyle = green;
    for (let i = 0; i < n * n; i++) {
      if (bytes.charCodeAt(i >> 3) & (128 >> (i & 7))) {
        ctx.fillRect(offsetX + i % n * unit, offsetY + Math.floor(i / n) * unit, unit, unit);
      }
    }
  }
  function label(text, y, font, color = green) {
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.fillText(text, 540, y, 860);
  }
  // Разбиваем названия и пожелания по словам. Если слово не помещается
  // даже на отдельной строке, делим по символам без потери текста.
  function lines(text, size, width, maxRows, y, italic) {
    if (!text) return;
    let rows = [];
    while (size >= 18) {
      ctx.font = (italic ? 'italic ' : '') + size + 'px Display,serif';
      rows = [];
      let line = '';
      for (const word of text.split(/\s+/)) {
        const joined = line ? line + ' ' + word : word;
        if (ctx.measureText(joined).width <= width) {
          line = joined;
        } else {
          if (line) rows.push(line);
          line = '';
          for (const char of word) {
            if (ctx.measureText(line + char).width > width) {
              rows.push(line);
              line = '';
            }
            line += char;
          }
        }
      }
      if (line) rows.push(line);
      if (rows.length <= maxRows) break;
      size -= 2;
    }
    ctx.fillStyle = italic ? clay : green;
    rows.forEach((s, i) => ctx.fillText(s, 540, y + (i - (rows.length - 1) / 2) * size * 1.22));
  }
  function preview() {
    if (!ctx) {
      downloadStatus.textContent = 'Для создания открытки нужен браузер с поддержкой Canvas.';
      return;
    }
    const [name, address] = places[place.value];
    const event = get('event').value.trim() || 'Праздничный вечер';
    const note = get('note').value.trim();
    const day = date.valueAsDate ? printDate.format(date.valueAsDate) : 'Выберите дату';
    const start = time.value ? 'Сбор гостей в ' + time.value.slice(0, 5) : 'Укажите время';
    const target = selectedName(link);
    const alt = [event,day,start,name,'Чебоксары, ' + address,note,'QR-код — ' + target];
    card.setAttribute('aria-label', alt.filter(Boolean).join('. '));
    ctx.fillStyle = cream;
    ctx.fillRect(0, 0, 1080, 1350);
    ctx.strokeStyle = green;
    ctx.lineWidth = 2;
    ctx.strokeRect(46, 46, 988, 1258);
    ctx.save();
    ctx.translate(454, 83);
    ctx.scale(2, 2);
    ctx.lineWidth = 1.45;
    ctx.fillStyle = green;ctx.fill(new Path2D(arch),'evenodd');
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    label('L O F T', 227, '700 28px Manrope,sans-serif');
    label('ПРИГЛАШЕНИЕ', 296, '700 25px Manrope,sans-serif', clay);
    lines(event, 74, 862, 2, 395, false);
    ctx.fillStyle = clay;
    ctx.fillRect(441, 500, 198, 2);
    label(day, 552, '700 42px Manrope,sans-serif');
    label(start, 604, '400 35px Manrope,sans-serif');
    label(name + ' · Чебоксары', note ? 668 : 703, '400 44px Display,serif');
    label(address, note ? 719 : 761, '400 33px Manrope,sans-serif');
    lines(note, 30, 856, 3, 788, true);
    qr(place.value + '_' + link.value);
    label(target, 1244, '700 29px Manrope,sans-serif', clay);
  }

  minDate();
  date.addEventListener('focus', minDate);
  get('form').addEventListener('input', () => {
    downloadStatus.textContent = '';
    preview();
  });
  get('form').addEventListener('submit', e => {
    e.preventDefault();
    minDate();
    if (!ctx || !e.currentTarget.reportValidity()) return;
    preview();
    try {
      const file = document.createElement('a');
      file.download = 'SD-LOFT-' + places[place.value][2] + '-' + date.value + '.png';
      file.href = card.toDataURL('image/png');
      document.body.appendChild(file);
      file.click();
      file.remove();
      downloadStatus.textContent = 'Если загрузка не началась, сохраните изображение из предпросмотра.';
    } catch {
      downloadStatus.textContent = 'Не удалось скачать открытку. Сохраните изображение из предпросмотра.';
    }
  });
  function prepareCard() {
    if (!get('invite').open) return;
    preview();
    if (document.fonts) {
      Promise.all([
        document.fonts.load('400 74px Display', 'Лофт'),
        document.fonts.load('italic 32px Display', 'Вечер'),
        document.fonts.load('700 36px Manrope', 'Вечер'),
        document.fonts.load('400 35px Manrope', 'Сбор')
      ]).then(preview, preview);
    }
  }
  get('invite').addEventListener('toggle', prepareCard);
  prepareCard();

  const count = get('count'), meal = get('meal'), hours = get('hours'), drinks = get('drinks');
  const total = get('total'), copy = get('copy'), manual = get('manual'), status = get('copy-status');
  const kilos = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:1});
  let shopping = '';
  function calculate() {
    status.textContent = '';
    manual.hidden = true;
    manual.value = '';
    const n = count.valueAsNumber;
    copy.disabled = !count.validity.valid;
    get('less').disabled = n <= +count.min;
    get('more').disabled = n >= +count.max;
    if (copy.disabled) {
      total.textContent = 'Укажите целое число гостей от 10 до 50.';
      shopping = '';
      return;
    }
    // Коэффициенты по длительности и порциям из GastroConcierge текущего сайта.
    const factor = {short:0.78, medium:1, full:1.32}[hours.value];
    const buffet = meal.value === 'lounge', bbq = meal.value === 'bbq', soft = drinks.value === 'soft';
    const weight = portion => kilos.format(n * portion * factor) + ' кг';
    const quantity = (portion, minimum = 1) => Math.max(minimum, Math.ceil(n * portion * factor));
    const items = [
      ['Закуски и салаты', weight(buffet ? 0.36 : 0.42)],
      [bbq ? 'Мясо и овощи для гриля' : 'Горячие блюда', weight(bbq ? 0.44 : buffet ? 0.25 : 0.34)]
    ];
    if (bbq) items.push(['Уголь по 3 кг', Math.ceil(n / 12) + ' уп.']);
    if (soft) {
      const sets = quantity(0.35);
      const unit = {one:'набор', few:'набора', many:'наборов'}[new Intl.PluralRules('ru-RU').select(sets)];
      items.push(['Лимонад по 0,75 л', quantity(0.45) + ' бут.'], ['Фрукты и морсы', sets + ' ' + unit]);
    } else {
      items.push(['Вино по 0,75 л', quantity(0.42, 2) + ' бут.'], ['Крепкие напитки по 0,5–0,7 л', quantity(0.22) + ' бут.']);
    }
    items.push(
      ['Вода, соки и тоники', quantity(soft ? 1.45 : 1.15) + ' л'],
      ['Пищевой лёд', quantity(0.38, 3) + ' кг'],
      ['Торт', kilos.format(n * 0.16) + ' кг']
    );
    const list = document.createElement('dl');
    for (const [title, value] of items) {
      const row = document.createElement('div'), term = document.createElement('dt'), amount = document.createElement('dd');
      term.textContent = title;
      amount.textContent = value;
      row.append(term, amount);
      list.append(row);
    }
    total.replaceChildren(list);
    shopping = [
      'SD LOFT · Примерный список покупок',
      [n + ' чел.', selectedName(hours), selectedName(meal), selectedName(drinks)].join(' · '),
      '',
      ...items.map(([title, value]) => '– ' + title + ' — ' + value)
    ].join('\n');
  }
  for (const input of [count, meal, hours, drinks]) input.addEventListener('input', calculate);
  function step(delta) {
    const previous = count.valueAsNumber;
    count.value = Number.isFinite(previous) ? Math.min(+count.max, Math.max(+count.min, Math.round(previous) + delta)) : 20;
    calculate();
  }
  get('less').addEventListener('click', () => step(-1));
  get('more').addEventListener('click', () => step(1));
  copy.addEventListener('click', async () => {
    const text = shopping;
    if (!text) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      if (text !== shopping) return;
      manual.hidden = false;
      manual.value = text;
      manual.focus();
      manual.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      if (ok) {
        manual.hidden = true;
        copy.focus();
      }
    }
    if (text === shopping) {
      status.textContent = ok ? 'Список скопирован.' : 'Автоматическое копирование недоступно. Скопируйте выделенный текст вручную.';
    }
  });
  calculate();
})();

