(function (global) {
  'use strict';

  var MAX_LEN = 24000;
  var MAX_CARS = 3;
  var MAX_DAYS = 365;

  /* ---------- 基础工具 ---------- */

  function daysBetween(startIso, endIso) {
    var a = startIso.split('-').map(Number);
    var b = endIso.split('-').map(Number);
    var ta = Date.UTC(a[0], a[1] - 1, a[2]);
    var tb = Date.UTC(b[0], b[1] - 1, b[2]);
    return Math.round((tb - ta) / 86400000);
  }

  function isShortString(s, max) {
    return typeof s === 'string' && s.trim().length > 0 && s.length <= max;
  }

  /**
   * 共用日期区间校验（UI 与 normalize 共用同一套算法，避免多套日期规则）。
   * 规则：合法日历日（UTC）、还车晚于取车、1..365 自然日；不限制过去的日期。
   * 返回 { ok: true, days } 或 { ok: false, message }。
   */
  function dateRange(start, end) {
    var res = { ok: false, message: '', days: 0 };
    var isValid = global.coastRentalBudget && typeof global.coastRentalBudget.isValidYmd === 'function'
      ? global.coastRentalBudget.isValidYmd
      : null;
    if (!isValid) {
      res.message = '日期校验不可用';
      return res;
    }
    if (!isValid(start)) {
      res.message = '取车日期不是有效日期';
      return res;
    }
    if (!isValid(end)) {
      res.message = '还车日期不是有效日期';
      return res;
    }
    var days = daysBetween(start, end);
    if (!(days >= 1)) {
      res.message = '还车日期需晚于取车日期';
      return res;
    }
    if (days > MAX_DAYS) {
      res.message = '租期最长 ' + MAX_DAYS + ' 天';
      return res;
    }
    res.ok = true;
    res.days = days;
    return res;
  }

  function parseFeeCents(raw) {
    if (typeof raw !== 'string') return null;
    var res = global.coastRentalBudget.parseCents(raw);
    if (!res || !res.ok) return null;
    return res.cents;
  }

  /* ---------- normalize ---------- */

  function normalize(x) {
    if (!x || typeof x !== 'object') return null;
    if (x.v !== 1) return null;

    var range = dateRange(x.start, x.end);
    if (!range.ok) return null;

    var people = x.people;
    if (!global.coastRentalBudget || typeof global.coastRentalBudget.validatePeople !== 'function') return null;
    var pv = global.coastRentalBudget.validatePeople(people, null);
    if (!pv || !pv.ok) return null;


    if (!Array.isArray(x.cars) || x.cars.length < 1 || x.cars.length > MAX_CARS) return null;

    var seenIds = Object.create(null);
    var cars = [];

    for (var i = 0; i < x.cars.length; i++) {
      var car = x.cars[i];
      if (!car || typeof car !== 'object') return null;

      if (!isShortString(car.id, 180) || seenIds[car.id]) return null;
      seenIds[car.id] = true;

      if (!isShortString(car.name, 160)) return null;

      if (!Number.isFinite(car.daily) || car.daily <= 0 || car.daily > 10000000) return null;
      if (car.weekly !== undefined && (!Number.isSafeInteger(car.weekly) ||
          car.weekly < car.daily || car.weekly > 7 * car.daily)) return null;

      var chargeFields = ['ownerDailyCents', 'ownerOnceCents', 'depositCents'];
      if (chargeFields.some(function (key) {
        var amount = car[key];
        return amount !== undefined && (!Number.isSafeInteger(amount) || amount < 0 || amount > 1000000000);
      })) return null;

      var seats = car.seats;
      if (seats !== null && !(Number.isInteger(seats) && seats > 0)) return null;

      if (typeof car.available !== 'boolean') return null;

      var fees = car.fees;
      if (!fees || typeof fees !== 'object') return null;

      var dailyCents = parseFeeCents(fees.daily);
      var oneOffCents = parseFeeCents(fees.oneOff);
      var capCents = parseFeeCents(fees.cap);
      if (dailyCents === null || oneOffCents === null || capCents === null) return null;

      cars.push({
        id: car.id,
        name: car.name,
        daily: car.daily,
        seats: seats,
        available: car.available,
        fees: {
          daily: fees.daily,
          oneOff: fees.oneOff,
          cap: fees.cap
        }
      });
      chargeFields.forEach(function (key) {
        if (car[key] !== undefined) cars[cars.length - 1][key] = car[key];
      });
      if (car.weekly !== undefined) cars[cars.length - 1].weekly = car.weekly;
    }

    var out = {
      v: 1,
      start: x.start,
      end: x.end,
      people: String(pv.people),
      cars: cars
    };

    /* 可选扩展：每人预算上限（A$）。留空表示不限；0 是有效的零上限。
       旧链接没有该字段，解码后仍保持原样；只有合法的金额才会写入。 */
    if (x.budgetLimit !== undefined) {
      if (typeof x.budgetLimit !== 'string') return null;
      var limit = x.budgetLimit.trim();
      if (limit) {
        if (parseFeeCents(limit) === null) return null;
        out.budgetLimit = limit;
      }
    }

    /* 可选扩展：最初查档的档期。仅当试算档期确实不同于源档期时才写入，
       且写入前严格校验；v1 旧链接没有该字段，解码后仍保持原样。 */
    if (x.sourceDates !== undefined) {
      var sd = x.sourceDates;
      if (!sd || !dateRange(sd.start, sd.end).ok) return null;
      if (sd.start !== x.start || sd.end !== x.end) {
        out.sourceDates = { start: sd.start, end: sd.end };
      }
    }

    return out;
  }

  /* ---------- encode / decode ---------- */

  function encode(x) {
    var n = normalize(x);
    if (!n) throw new Error('请检查同行人数及每辆车的额外费用。');
    var fragment = '#trip=' + encodeURIComponent(JSON.stringify(n));
    if (fragment.length > MAX_LEN) throw new Error('行程数据过长，请检查输入后再分享。');
    return fragment;
  }

  function decode(hash) {
    if (typeof hash !== 'string') return null;
    var idx = hash.indexOf('#trip=');
    if (idx !== 0) return null;
    var raw = hash.slice(idx + 6);
    if (hash.length > MAX_LEN) return null;
    var json;
    try {
      json = decodeURIComponent(raw);
    } catch (err) {
      return null;
    }
    if (json.length > MAX_LEN) return null;
    var parsed;
    try {
      parsed = JSON.parse(json);
    } catch (err) {
      return null;
    }
    return normalize(parsed);
  }

  /* ---------- 预算计算 ---------- */

  function computeBudgets(trip) {
    var days = daysBetween(trip.start, trip.end);
    var people = Number(trip.people);
    var out = [];

    /* 每人预算上限：留空表示不限；0 是有效的零上限 */
    var limitCents = trip.budgetLimit === undefined ? null : parseFeeCents(trip.budgetLimit);

    for (var i = 0; i < trip.cars.length; i++) {
      var car = trip.cars[i];
      var fees = car.fees;

      var dailyFee = parseFeeCents(fees.daily) / 100;
      var oneOff = parseFeeCents(fees.oneOff) / 100;
      var cap = fees.cap.trim() === '' ? null : parseFeeCents(fees.cap) / 100;

      var quote = global.coastRentalBudget.quote(car, days);
      var result = global.coastRentalBudget.calculate({
        days: days,
        baseCost: quote.rentalCents / 100,
        people: people,
        daily: dailyFee,
        oneOff: oneOff,
        cap: cap
      });

      var seatsOk = (car.seats === null || car.seats >= people);

      /* 各车人均已四舍五入到整数分，差额用同一口径计算 */
      var eachCents = Math.round(result.each * 100);
      var balance = limitCents === null ? null : limitCents - eachCents;

      out.push({
        car: car,
        quote: quote,
        total: Math.round(result.total * 100),
        extras: Math.round(result.extras * 100),
        each: eachCents,
        dailyFee: dailyFee,
        oneOff: oneOff,
        cap: cap,
        seatsOk: seatsOk,
        limitCents: limitCents,
        balance: balance,
        /* 改期时只看座位，不再套用源档期的可租判断 */
        usable: seatsOk && (car.available || Boolean(trip.sourceDates))
      });
    }

    return { days: days, people: people, limitCents: limitCents, rows: out };
  }

  function money(cents) {
    return global.coastRentalBudget.money(cents);
  }

  function priceChange(label, cents) {
    if (cents === 0) return label + '持平';
    return label + (cents > 0 ? '多 ' : '省 ') + money(Math.abs(cents));
  }

  /* ---------- 预算内筛选 ---------- */

  function latestAffordableReturn(trip) {
    var trial = normalize(trip);
    if (!trial || trial.budgetLimit === undefined) return null;
    var sourceDates = trip.sourceDates || { start: trip.start, end: trip.end };
    var end = new Date(trip.end + 'T00:00:00Z');
    // At the original dates availability can differ, so check each shorter period in order.
    for (var days = daysBetween(trip.start, trip.end) - 1; days > 0; days--) {
      end.setUTCDate(end.getUTCDate() - 1);
      trial.end = end.toISOString().slice(0, 10);
      trial.sourceDates = trial.start === sourceDates.start && trial.end === sourceDates.end ? null : sourceDates;
      var rows = computeBudgets(trial).rows;
      var cheapest = null;
      rows.forEach(function (row) {
        if (row.usable && row.balance >= 0 && (!cheapest || row.each < cheapest.each)) cheapest = row;
      });
      if (cheapest) return { end: trial.end, days: days, row: cheapest };
    }
    return null;
  }

  function applyBudgetFilter(container, calc, enabled) {
    // render emits one card per row, in the same order, including unavailable cars.
    var cards = container.querySelectorAll('[data-share-car]');
    var matchingCars = [];
    var cheapest = null;
    calc.rows.forEach(function (row, index) {
      var withinBudget = row.usable && row.balance >= 0;
      if (withinBudget) matchingCars.push(row.car);
      cards[index].hidden = enabled && !withinBudget;
      if (row.usable && (!cheapest || row.each < cheapest.each)) cheapest = row;
    });
    return { hits: matchingCars.length, total: calc.rows.length, cheapest: cheapest, cars: matchingCars };
  }

  /* ---------- 渲染 ---------- */

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = String(text);
    return node;
  }

  var rentalAmounts = [
    {key: 'rentalCents', label: '整段租金'},
    {key: 'pickupCents', label: '取车应付总额'},
    {key: 'depositCents', label: '可退押金'}
  ];

  function chargeGaps(offers) {
    var pairs = [];
    offers.forEach(function (first, i) {
      for (var j = i + 1; j < offers.length; j++) {
        var second = offers[j];
        var amounts = rentalAmounts.map(function (metric) {
          var diff = first.quote[metric.key] - second.quote[metric.key];
          return {
            label: metric.label,
            value: diff === 0 ? '相同' : (diff > 0 ? '多 ' : '少 ') + money(Math.abs(diff))
          };
        });
        pairs.push({label: first.label + ' 相比 ' + second.label, amounts: amounts});
      }
    });
    return pairs;
  }

  function chargeGapList(offers) {
    var list = el('ul', 'gap-list');
    chargeGaps(offers).forEach(function (comparison) {
      var pair = el('li', 'rental-gap-pair');
      pair.appendChild(el('h4', '', comparison.label));
      var amounts = el('dl', 'rental-gap-amounts');
      comparison.amounts.forEach(function (amount) {
        var row = el('div');
        row.appendChild(el('dt', '', amount.label));
        row.appendChild(el('dd', '', amount.value));
        amounts.appendChild(row);
      });
      pair.appendChild(amounts);
      list.appendChild(pair);
    });
    return list;
  }

  function render(container, trip) {
    if (!container) return;
    container.textContent = '';

    var norm = normalize(trip);
    if (!norm) {
      throw new Error('行程链接无效');
    }

    var changed = Boolean(norm.sourceDates);
    var calc = computeBudgets(norm);

    // Keep passengers and fees fixed so the comparison isolates the rental dates.
    var sourceCalc = changed ? computeBudgets({
      start: norm.sourceDates.start, end: norm.sourceDates.end,
      people: norm.people, cars: norm.cars
    }) : null;

    var head = el('div', 'share-head');
    head.appendChild(el('p', 'share-dates',
      norm.start + ' → ' + norm.end + '（' + calc.days + ' 天，' + calc.people + ' 人）'));
    /* 有效上限只在头部写一次，金额明确 */
    if (calc.limitCents !== null) {
      head.appendChild(el('p', 'share-budget-limit',
        '每人预算上限 ' + money(calc.limitCents)));
    }
    if (sourceCalc) {
      head.appendChild(el('p', 'share-period-explain',
        '原租期 ' + norm.sourceDates.start + ' → ' + norm.sourceDates.end +
        '（' + sourceCalc.days + ' 天）。两个租期均按当前人数和费用估算。'));
    }
    container.appendChild(head);

    var usable = calc.rows.filter(function (r) { return r.usable; });
    var names = calc.rows.map(function (row) { return row.car.name; });
    calc.rows.forEach(function (row, index) {
      var name = names[index];
      row.label = names.indexOf(name) === names.lastIndexOf(name) ? name : name + '（车辆 ' + (index + 1) + '）';
    });
    var minEach = null;
    for (var i = 0; i < usable.length; i++) {
      if (minEach === null || usable[i].each < minEach) minEach = usable[i].each;
    }
    var showRank = usable.length > 1;

    for (var j = 0; j < calc.rows.length; j++) {
      var row = calc.rows[j];
      var car = row.car;

      var art = el('article', 'share-car');
      art.setAttribute('data-share-car', car.id);

      var title = el('div', 'share-car-title');
      title.appendChild(el('h2', 'share-name', row.label));
      art.appendChild(title);

      if (!car.available && !changed) {
        art.appendChild(el('p', 'share-note', '分享时该档期不可租。'));
        container.appendChild(art);
        continue;
      }

      if (!row.seatsOk) {
        art.appendChild(el('p', 'share-note',
          '这辆车只有 ' + car.seats + ' 个座位，坐不下 ' + calc.people + ' 人。'));
        container.appendChild(art);
        continue;
      }

      var summary = el('div', 'share-each');
      summary.appendChild(el('span', 'share-each-label', '人均 '));
      summary.appendChild(el('span', 'share-each-value', money(row.each)));
      art.appendChild(summary);

      if (showRank) {
        var rank = el('p', 'share-gap');
        if (row.each === minEach) {
          var tied = usable.filter(function (r) { return r.each === minEach; }).length > 1;
          rank.textContent = tied ? '同为最低' : '人均最低';
        } else {
          var gap = row.each - minEach;
          rank.textContent = '每人多 ' + money(gap);
        }
        art.appendChild(rank);
      }

      /* 每人余额：只在有有效上限且该车可估价时显示 */
      if (row.limitCents !== null) {
        var balanceText;
        if (row.balance === 0) {
          balanceText = '刚好用完预算';
        } else if (row.balance > 0) {
          balanceText = '每人剩余 ' + money(row.balance);
        } else {
          balanceText = '每人超出 ' + money(-row.balance);
        }
        var balanceLine = el('p', 'share-budget-balance', balanceText);
        if (row.balance < 0) balanceLine.classList.add('over-limit');
        art.appendChild(balanceLine);
      }

      if (car.seats === null) art.appendChild(el('p', 'share-note', '座位数待核实'));
      if (changed) {
        art.appendChild(el('p', 'share-note share-period-pending',
          '新档期待确认'));
      }
      art.appendChild(el('p', 'share-totals', '行程合计 ' + money(row.total) + '　·　含自填费用 ' + money(row.extras)));

      if (row.quote.depositCents || row.quote.ownerFeesCents) {
        art.appendChild(el('p', 'share-note', '整段租金 ' + money(row.quote.rentalCents) +
          ' · 取车应付 ' + money(row.quote.pickupCents) + ' · 其中可退押金 ' + money(row.quote.depositCents)));
      }

      if (sourceCalc) {
        var original = sourceCalc.rows[j];
        var delta = el('div', 'share-period-delta');
        if (original.usable) {
          delta.appendChild(el('p', 'share-period-delta-line',
            '比原租期' + priceChange('整段', row.total - original.total) +
            ' · ' + priceChange('每人', row.each - original.each)));
          delta.appendChild(el('p', 'share-period-delta-note',
            '原租期合计 ' + money(original.total) + ' · 人均 ' + money(original.each)));
        } else {
          delta.appendChild(el('p', 'share-period-delta-none', '原档期不可租，无可比预算'));
        }
        art.appendChild(delta);
      }

      var details = el('details', 'share-breakdown');
      details.appendChild(el('summary', 'share-breakdown-summary', '费用明细'));

      var baseCents = row.quote.baseCents;
      var list = el('ul', 'share-breakdown-list');
      var rate = car.weekly ? '日租 ' + money(Math.round(car.daily * 100)) + '，每 7 天封顶 ' + money(car.weekly * 100) :
        car.daily + ' × ' + calc.days + ' 天';
      list.appendChild(el('li', 'share-line-base', '基础租金（' + rate + '）：' + money(baseCents)));
      if (row.quote.ownerFeesCents) list.appendChild(el('li', '', '车主必付费用合计：' + money(row.quote.ownerFeesCents)));
      list.appendChild(el('li', 'share-line-daily', '每日附加费：' + money(Math.round(row.dailyFee * 100))));
      list.appendChild(el('li', 'share-line-oneoff', '一次性费用：' + money(Math.round(row.oneOff * 100))));
      list.appendChild(el('li', 'share-line-cap', '封顶：' + (row.cap === null ? '不封顶' : money(Math.round(row.cap * 100)))));
      details.appendChild(list);

      art.appendChild(details);
      container.appendChild(art);
    }
    return calc;
  }

  global.coastTripShare = {
    encode: encode,
    decode: decode,
    render: render,
    chargeGaps: chargeGaps,
    chargeGapList: chargeGapList,
    rentalAmounts: rentalAmounts,
    dateRange: dateRange,
    applyBudgetFilter: applyBudgetFilter,
    latestAffordableReturn: latestAffordableReturn
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = global.coastTripShare;
  }
})(typeof window !== 'undefined' ? window : globalThis);
