(function () {
  'use strict';
  var YMD = /^\d{4}-\d{2}-\d{2}$/;

  function isValidYmd(s) {
    if (typeof s !== 'string' || !YMD.test(s)) return false;
    var p = s.split('-');
    var y = Number(p[0]), m = Number(p[1]), d = Number(p[2]);
    if (!isFinite(y) || !isFinite(m) || !isFinite(d)) return false;
    if (m < 1 || m > 12 || d < 1 || d > 31) return false;
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function parseCents(raw) {
    if (raw === null || raw === undefined) return { ok: true, cents: 0 };
    var s = String(raw).trim();
    if (s === '') return { ok: true, cents: 0 };
    if (!/^\d*(\.\d*)?$/.test(s) || s === '.') return { ok: false, cents: 0 };
    var parts = s.split('.');
    if (parts.length > 2) return { ok: false, cents: 0 };
    var intPart = parts[0] === '' ? '0' : parts[0];
    var frac = parts.length === 2 ? parts[1] : '';
    if (parts.length === 2 && frac === '') return { ok: false, cents: 0 };   /* "12." 视为无效 */
    if (!/^\d+$/.test(intPart)) return { ok: false, cents: 0 };
    if (frac.length > 2) return { ok: false, cents: 0 };
    var cents = parseInt(intPart, 10) * 100 + (frac === '' ? 0 : parseInt((frac + '00').slice(0, 2), 10));
    if (!isFinite(cents) || cents > 1000000000) return { ok: false, cents: 0 };
    return { ok: true, cents: cents };
  }

  function centsToDollars(cents) { return cents / 100; }

  function money(cents) {
    var v = Math.abs(Number(cents) || 0);
    var s = (v / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return 'A$' + s;
  }

  function baseRent(car, days) {
    if (!car.weekly) return car.daily * days;
    return Math.floor(days / 7) * car.weekly + Math.min((days % 7) * car.daily, car.weekly);
  }

  function quote(car, days) {
    var baseCents = Math.round(baseRent(car, days) * 100);
    var ownerFeesCents = (car.ownerDailyCents || 0) * days + (car.ownerOnceCents || 0);
    var depositCents = car.depositCents || 0;
    var rentalCents = baseCents + ownerFeesCents;
    return {baseCents: baseCents, ownerFeesCents: ownerFeesCents, rentalCents: rentalCents,
      depositCents: depositCents, pickupCents: rentalCents + depositCents};
  }

  function calculate(opts) {
    opts = opts || {};
    var days = Math.floor(Number(opts.days));
    if (!isFinite(days) || days <= 0) days = 0;
    var people = Math.floor(Number(opts.people));
    if (!isFinite(people) || people <= 0) people = 1;

    /* 基础租金已是澳元，转成整数分再参与运算 */
    var baseCents = Math.round((Number(opts.baseCost) || 0) * 100);
    var dailyCents = Math.round((Number(opts.daily) || 0) * 100);
    var oneOffCents = Math.round((Number(opts.oneOff) || 0) * 100);

    /* 每日费先按整租期算，再与封顶比较：min(daily * days, cap) */
    var dailyTotal = dailyCents * days;
    if (opts.cap !== null && opts.cap !== undefined && isFinite(Number(opts.cap))) {
      var capCents = Math.round(Number(opts.cap) * 100);
      if (capCents < 0) capCents = 0;
      if (dailyTotal > capCents) dailyTotal = capCents;
    }

    var extrasCents = dailyTotal + oneOffCents;
    var totalCents = baseCents + extrasCents;

    return {
      base: centsToDollars(baseCents),
      extras: centsToDollars(extrasCents),
      total: centsToDollars(totalCents),
      each: centsToDollars(Math.round(totalCents / people))
    };
  }

  function validatePeople(raw, seats) {
    var res = { ok: false, message: '' };
    var s = String(raw === null || raw === undefined ? '' : raw).trim();
    if (s === '') { res.message = '请填写出行人数'; return res; }
    if (!/^\d+$/.test(s)) { res.message = '人数需为整数'; return res; }
    var n = parseInt(s, 10);
    if (!Number.isSafeInteger(n)) { res.message = '人数需为整数'; return res; }
    if (n < 1) { res.message = '人数至少 1 人'; return res; }
    if (typeof seats === 'number' && isFinite(seats) && seats > 0 && n > seats) {
      res.message = '人数不能超过座位数（最多 ' + seats + ' 人）';
      return res;
    }
    res.ok = true;
    res.people = n;
    return res;
  }

  window.coastRentalBudget = {isValidYmd, parseCents, money, baseRent, quote, calculate, validatePeople};
})();
