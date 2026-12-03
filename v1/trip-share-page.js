(function () {
  'use strict';

  var PUBLIC = 'https://ninanahu-coder.github.io/coastline-trip-viewer/v1/';
  var HINT = '每日附加费按租期累加。全程上限留空表示不限，填 0 表示免收每日附加费。';

  var host = document.getElementById('sharedTrip');
  var share = window.coastTripShare;
  var budget = window.coastRentalBudget;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function show() {
    host.replaceChildren();
    var draft = share.decode(location.hash);
    if (!draft) {
      host.textContent = '无法读取这份预算，请让分享人重新复制完整链接。';
      return;
    }

    var editor = el('section', 'trip-editor');
    editor.id = 'tripEditor';

    /* 最初查档的档期：解码后始终保留，即使后续改期或再分享也不变 */
    var sourceDates = draft.sourceDates || { start: draft.start, end: draft.end };
    draft.sourceDates = sourceDates;

    // 同行人数
    editor.appendChild(el('h2', 'trip-editor-title', '试算我的预算'));

    // 取车 / 还车日期
    var dateRow = el('div', 'trip-date-row');
    var startBox = el('div', 'trip-date-field');
    var startLabel = el('label', 'trip-label', '取车日期');
    startLabel.setAttribute('for', 'editStart');
    var startInput = el('input', 'trip-input');
    startInput.id = 'editStart';
    startInput.type = 'date';
    startInput.value = draft.start;
    startBox.appendChild(startLabel);
    startBox.appendChild(startInput);
    dateRow.appendChild(startBox);

    var endBox = el('div', 'trip-date-field');
    var endLabel = el('label', 'trip-label', '还车日期');
    endLabel.setAttribute('for', 'editEnd');
    var endInput = el('input', 'trip-input');
    endInput.id = 'editEnd';
    endInput.type = 'date';
    endInput.value = draft.end;
    endBox.appendChild(endLabel);
    endBox.appendChild(endInput);
    dateRow.appendChild(endBox);

    editor.appendChild(dateRow);

    var dateNote = el('p', 'trip-hint trip-date-note');
    editor.appendChild(dateNote);

    var chargeGaps = el('section', 'share-charge-gaps');
    chargeGaps.setAttribute('aria-labelledby', 'shareGapTitle');
    var gapTitle = el('h3', '', '租车费用差额');
    gapTitle.id = 'shareGapTitle';
    chargeGaps.appendChild(gapTitle);
    var gapContent = el('div');
    chargeGaps.appendChild(gapContent);
    editor.appendChild(chargeGaps);

    var peopleField = el('div', 'trip-field');
    var peopleLabel = el('label', 'trip-label', '同行人数');
    peopleLabel.setAttribute('for', 'editPeople');
    var peopleInput = el('input', 'trip-input');
    peopleInput.id = 'editPeople';
    peopleInput.type = 'text';
    peopleInput.inputMode = 'numeric';
    peopleInput.value = draft.people;
    peopleField.appendChild(peopleLabel);
    peopleField.appendChild(peopleInput);
    editor.appendChild(peopleField);

    // 每人预算上限（A$）：留空表示不限，填 0 表示零上限
    var budgetField = el('div', 'trip-field');
    var budgetLabel = el('label', 'trip-label', '每人预算上限（A$）');
    budgetLabel.setAttribute('for', 'editBudgetLimit');
    var budgetInput = el('input', 'trip-input');
    budgetInput.id = 'editBudgetLimit';
    budgetInput.type = 'text';
    budgetInput.inputMode = 'decimal';
    budgetInput.value = draft.budgetLimit || '';
    budgetInput.placeholder = '不限';
    budgetField.appendChild(budgetLabel);
    budgetField.appendChild(budgetInput);
    editor.appendChild(budgetField);

    // 各车费用
    var details = el('details', 'trip-fees');
    var summary = el('summary', 'trip-fees-summary', '调整各车费用');
    details.appendChild(summary);

    var cars = draft.cars;
    var select = null;
    if (cars.length > 1) {
      var picker = el('div', 'trip-fee-picker');
      var pickerLabel = el('label', 'trip-label', '选择要调整的车');
      pickerLabel.setAttribute('for', 'feeCarSelect');
      select = el('select', 'trip-select');
      select.id = 'feeCarSelect';
      cars.forEach(function (car) {
        var opt = el('option', null, car.name || '');
        opt.value = car.id;
        select.appendChild(opt);
      });
      picker.appendChild(pickerLabel);
      picker.appendChild(select);
      details.appendChild(picker);
    }

    var feeInputs = [];
    cars.forEach(function (car, index) {
      var fs = el('fieldset', 'trip-fee-group');
      fs.setAttribute('data-fee-group', car.id);
      fs.hidden = index !== 0;
      var legend = el('legend', 'trip-fee-legend', car.name || '');
      fs.appendChild(legend);

      var fees = car.fees;
      ['daily', 'oneOff', 'cap'].forEach(function (key) {
        var box = el('div', 'trip-field');
        var id = 'fee-' + index + '-' + key;
        var lab = el('label', 'trip-label', key === 'daily' ? '每日附加费' : key === 'oneOff' ? '一次性费用' : '每日费全程上限');
        lab.setAttribute('for', id);
        var input = el('input', 'trip-input');
        input.id = id;
        input.type = 'text';
        input.setAttribute('data-fee-car', car.id);
        input.setAttribute('data-fee-key', key);
        input.value = fees[key];
        input.inputMode = 'decimal';
        input.placeholder = key === 'cap' ? '无上限' : '0.00';
        box.appendChild(lab);
        box.appendChild(input);
        fs.appendChild(box);
        feeInputs.push({ input: input, car: car, key: key });
      });

      details.appendChild(fs);
    });

    var hint = el('p', 'trip-hint', HINT);
    details.appendChild(hint);
    var preview = el('p', 'trip-edit-preview');
    preview.setAttribute('aria-live','polite');
    details.appendChild(preview);
    editor.appendChild(details);

    // 生成区
    var shareBox = el('div', 'trip-fork');
    var forkBtn = el('button', 'trip-btn', '生成我的分享链接');
    forkBtn.id = 'forkShare';
    forkBtn.type = 'button';
    forkBtn.disabled = true;
    shareBox.appendChild(forkBtn);

    /* 单步分享预算摘要：与生成链接并列，一步把「摘要 + 可编辑链接」发给同行 */
    var revision = 0;
    var canNativeShare = typeof navigator.share === 'function';
    var shareSummaryBtn = el('button', 'trip-btn trip-btn-secondary', canNativeShare ? '分享预算摘要' : '复制预算摘要');
    shareSummaryBtn.id = 'shareBudgetSummary';
    shareSummaryBtn.type = 'button';
    shareSummaryBtn.disabled = true;
    /* 设备不支持原生分享时，退回为「复制预算摘要」 */
    shareBox.appendChild(shareSummaryBtn);

    var sharePicker = el('fieldset', 'trip-share-picker');
    sharePicker.appendChild(el('legend', '', '选择要分享的预算内车辆'));
    var choices = el('div', 'trip-share-choices');
    sharePicker.appendChild(choices);
    var budgetOnlyBtn = el('button', 'trip-btn');
    budgetOnlyBtn.id = 'shareWithinBudget';
    budgetOnlyBtn.type = 'button';
    sharePicker.appendChild(budgetOnlyBtn);
    shareBox.prepend(sharePicker);

    var output = el('div', 'trip-fork-output');
    output.hidden = true;
    var urlLabel = el('label', 'trip-label', '你的分享链接');
    urlLabel.setAttribute('for', 'forkUrl');
    var urlInput = el('input', 'trip-input');
    urlInput.id = 'forkUrl';
    urlInput.type = 'text';
    urlInput.readOnly = true;
    var copyBtn = el('button', 'trip-btn trip-btn-secondary', '复制');
    copyBtn.id = 'forkCopy';
    copyBtn.type = 'button';
    output.appendChild(urlLabel);
    output.appendChild(urlInput);
    output.appendChild(copyBtn);
    shareBox.appendChild(output);

    /* 剪贴板不可用时的兜底：可选择、只读的多行摘要 */
    var summaryFallback = el('div', 'trip-summary-fallback');
    summaryFallback.hidden = true;
    var summaryFallbackLabel = el('label', 'trip-label', '预算摘要（请手动复制）');
    summaryFallbackLabel.setAttribute('for', 'budgetSummaryText');
    var summaryTextarea = el('textarea', 'trip-input trip-summary-text');
    summaryTextarea.id = 'budgetSummaryText';
    summaryTextarea.readOnly = true;
    summaryTextarea.rows = 6;
    summaryFallback.appendChild(summaryFallbackLabel);
    summaryFallback.appendChild(summaryTextarea);
    shareBox.appendChild(summaryFallback);

    /* 撤销恢复：次要按钮，平时隐藏，改动后出现 */
    var restoreBtn = el('button', 'trip-btn trip-btn-secondary trip-restore-btn', '恢复收到的预算');
    restoreBtn.id = 'restoreBudget';
    restoreBtn.type = 'button';
    restoreBtn.hidden = true;
    editor.appendChild(restoreBtn);

    var status = el('p', 'trip-status');
    status.setAttribute('role', 'status');
    shareBox.appendChild(status);

    editor.appendChild(shareBox);
    host.appendChild(editor);

    /* 结果区：外层只装筛选条与提示，内层由 share.render() 重绘，避免筛选条被清掉 */
    var results = el('div', 'trip-results');
    results.id = 'shareResults';
    host.appendChild(results);

    /* 「只看预算内车辆」筛选条：默认关，仅影响本页展示 */
    var filterBar = el('div', 'share-filter-bar');
    var filterInput = el('input', 'share-filter-input');
    filterInput.id = 'budgetOnlyToggle';
    filterInput.type = 'checkbox';
    var filterLabel = el('label', 'share-filter-label', '只看预算内车辆');
    filterLabel.setAttribute('for', 'budgetOnlyToggle');
    var filterCount = el('p', 'share-filter-count');
    filterCount.setAttribute('role', 'status');
    filterBar.appendChild(filterInput);
    filterBar.appendChild(filterLabel);
    filterBar.appendChild(filterCount);
    var undoLimitBtn = el('button', 'share-filter-undo');
    undoLimitBtn.type = 'button';
    undoLimitBtn.hidden = true;
    filterBar.appendChild(undoLimitBtn);
    results.appendChild(filterBar);

    /* 筛选开且无命中时的提示 */
    var filterEmpty = el('div', 'share-filter-empty');
    filterEmpty.hidden = true;
    filterEmpty.setAttribute('aria-live', 'polite');
    results.appendChild(filterEmpty);

    /* 车辆卡由这一层渲染，筛选只切换 hidden，不删除卡片 */
    var carList = el('div', 'trip-car-list');
    carList.id = 'shareCarList';
    results.appendChild(carList);

    /* 筛选状态：默认关闭。不写 localStorage，也不改 URL。 */
    var currentCalculation = null;
    var budgetCars = [];
    // Until the first manual choice, keep the original one-click "all within budget" action.
    var chosenIds = null;

    // Order is fixed for the lifetime of this link, including the fees of hidden cars.
    var fields = [startInput, endInput, peopleInput, budgetInput].concat(feeInputs.map(function (entry) {
      return entry.input;
    }));
    var receivedValues = fieldValues();
    var undoValues = null;
    var previousLimit = null;

    function fieldValues() {
      return fields.map(function (field) { return field.value; });
    }

    function syncDraftFromInputs() {
      draft.start = startInput.value;
      draft.end = endInput.value;
      draft.people = peopleInput.value;
      /* 上限留空表示不限：不写入字段，旧链接编码也不带该字段 */
      draft.budgetLimit = budgetInput.value.trim();
      feeInputs.forEach(function (entry) { entry.car.fees[entry.key] = entry.input.value; });
    }

    function onManualEdit(event) {
      if (event && event.target === budgetInput) previousLimit = null;
      undoValues = null;
      syncDraftFromInputs();
      refresh();
    }

    fields.forEach(function (field) { field.addEventListener('input', onManualEdit); });
    startInput.addEventListener('change', onManualEdit);
    endInput.addEventListener('change', onManualEdit);

    restoreBtn.addEventListener('click', function () {
      previousLimit = null;
      var undoing = undoValues !== null;
      var values = undoing ? undoValues : receivedValues;
      undoValues = undoing ? null : fieldValues();
      fields.forEach(function (field, index) { field.value = values[index]; });
      syncDraftFromInputs();
      refresh();
      if (!forkBtn.disabled) {
        status.textContent = undoing ? '已回到刚才的试算。' : '已恢复收到的预算。';
      }
    });

    if (select) {
      select.addEventListener('change', function () {
        var groups = details.querySelectorAll('[data-fee-group]');
        for (var i = 0; i < groups.length; i++) {
          groups[i].hidden = groups[i].getAttribute('data-fee-group') !== select.value;
        }
        updatePreview();
      });
    }

    forkBtn.addEventListener('click', generate);
    copyBtn.addEventListener('click', copyUrl);
    shareSummaryBtn.addEventListener('click', function () { shareBudget(draft); });
    budgetOnlyBtn.addEventListener('click', function () {
      var selected = selectedBudgetCars();
      if (selected.length) shareBudget(Object.assign({}, draft, {cars: selected}));
    });
    choices.addEventListener('change', function (event) {
      var input = event.target;
      if (input.type !== 'checkbox') return;
      if (chosenIds === null) chosenIds = new Set(budgetCars.map(function (car) { return car.id; }));
      if (input.checked) chosenIds.add(input.value);
      else chosenIds.delete(input.value);
      invalidateSharing();
      updateShareButtons();
    });

    refresh();

    function refresh() {
      undoLimitBtn.hidden = previousLimit === null;
      if (previousLimit !== null) {
        undoLimitBtn.textContent = '撤销调额，回到 ' + budget.money(budget.parseCents(previousLimit).cents);
      }
      if (!draft.budgetLimit) filterInput.checked = false;
      restoreBtn.hidden = !undoValues && fields.every(function (field, index) {
        return field.value === receivedValues[index];
      });
      restoreBtn.textContent = undoValues ? '撤销恢复' : '恢复收到的预算';
      invalidateSharing();

      var firstError = null;

      /* 日期校验（共用 trip-share.dateRange，与 normalize 同一套规则） */
      var dateRes = share.dateRange(draft.start, draft.end);
      if (!dateRes.ok) {
        startInput.setAttribute('aria-invalid', 'true');
        endInput.setAttribute('aria-invalid', 'true');
        firstError = '取还车日期：' + (dateRes.message || '填写有误');
        dateNote.textContent = '';
        clearResults();
        preview.textContent = '';
        forkBtn.disabled = true;
        status.textContent = firstError;
        return;
      }
      startInput.removeAttribute('aria-invalid');
      endInput.removeAttribute('aria-invalid');

      if (draft.start !== sourceDates.start || draft.end !== sourceDates.end) {
        dateNote.textContent = '共 ' + dateRes.days + ' 天，按分享时的费率试算，新档期待确认。';
      } else {
        dateNote.textContent = '共 ' + dateRes.days + ' 天，还车日不计费。';
      }

      var peopleRes = budget.validatePeople(draft.people, null);
      if (!peopleRes.ok) {
        peopleInput.setAttribute('aria-invalid', 'true');
        if (!firstError) {
          firstError = '同行人数：' + (peopleRes.message || '填写有误');
        }
      } else {
        peopleInput.removeAttribute('aria-invalid');
      }

      feeInputs.forEach(function (entry) {
        var res = budget.parseCents(entry.input.value);
        if (!res.ok) {
          entry.input.setAttribute('aria-invalid', 'true');
          if (!firstError) {
            firstError = (entry.car.name || '该车') + '的' + (entry.key === 'daily' ? '每日附加费' : entry.key === 'oneOff' ? '一次性费用' : '每日费全程上限') + '：金额要填非负数字，最多两位小数';
          }
        } else {
          entry.input.removeAttribute('aria-invalid');
        }
      });

      /* 每人预算上限：留空不限；其余交给 budget.parseCents 校验（与各车费用同一套规则） */
      if (budget.parseCents(draft.budgetLimit).ok) {
        budgetInput.removeAttribute('aria-invalid');
      } else {
        budgetInput.setAttribute('aria-invalid', 'true');
        if (!firstError) firstError = '每人预算上限需为 0 至 A$10,000,000 的金额，最多两位小数。';
      }

      if (firstError) {
        status.textContent = firstError;
        preview.textContent = '';
        clearResults();
        forkBtn.disabled = true;
        return;
      }

      currentCalculation = share.render(carList, draft);
      applyFilter();
      updatePreview();
      forkBtn.disabled = false;
      updateShareButtons();
    }

    function updatePreview() {
      var index = select ? select.selectedIndex : 0;
      var card = carList.querySelectorAll('[data-share-car]')[index];
      var summary = card && (card.querySelector('.share-each') || card.querySelector('.share-note'));
      var gap = card && card.querySelector('.share-gap');
      preview.textContent = summary ? summary.textContent + (gap ? ' · ' + gap.textContent : '') : '';
    }

    /* ---------- 「只看预算内车辆」筛选 ---------- */

    /* 切换复选框不算编辑：不重算预算、不清草稿链接、不清撤销 */
    function clearResults() {
      currentCalculation = null;
      carList.replaceChildren();
      gapContent.replaceChildren();
      chargeGaps.hidden = true;
      clearFilterOutput();
    }

    function clearFilterOutput() {
      budgetCars = [];
      sharePicker.hidden = true;
      choices.replaceChildren();
      filterBar.hidden = true;
      filterEmpty.hidden = true;
      filterCount.textContent = '';
      filterEmpty.textContent = '';
    }

    function applyFilter() {
      if (!currentCalculation) return;
      var filtering = currentCalculation.limitCents !== null && filterInput.checked;
      var offers = currentCalculation.rows.filter(function (row) {
        return row.usable && (!filtering || row.balance >= 0);
      });
      chargeGaps.hidden = currentCalculation.rows.length < 2;
      if (!chargeGaps.hidden) {
        gapContent.replaceChildren(offers.length >= 2 ? share.chargeGapList(offers) :
          el('p', 'trip-hint', filtering ? '预算内可比较的车辆不足两辆。' : '当前档期和人数下，可比较的车辆不足两辆。'));
      }

      if (currentCalculation.limitCents === null) {
        clearFilterOutput();
        return;
      }
      filterBar.hidden = false;
      var state = share.applyBudgetFilter(carList, currentCalculation, filterInput.checked);
      budgetCars = state.cars;
      sharePicker.hidden = false;
      renderChoices();
      filterCount.textContent = '预算内 ' + state.hits + ' / ' + state.total + ' 辆车';
      filterEmpty.hidden = !filterInput.checked || state.hits !== 0;
      if (filterEmpty.hidden) return;
      filterEmpty.textContent = state.cheapest
        ? '最低的是「' + state.cheapest.car.name + '」，每人至少再加 ' + budget.money(-state.cheapest.balance) + '。'
        : '按当前人数和档期，没有可供比较的车辆。';
      if (!state.cheapest) return;
      var minimum = (state.cheapest.each / 100).toFixed(2);
      if (budget.parseCents(minimum).ok) {
        var adjust = el('button', 'share-filter-adjust', '将每人上限调至 ' + budget.money(state.cheapest.each));
        adjust.id = 'useMinimumBudget';
        adjust.type = 'button';
        adjust.addEventListener('click', function () {
          previousLimit = budgetInput.value;
          budgetInput.value = minimum;
          onManualEdit();
          filterInput.focus({preventScroll: true});
        });
        filterEmpty.appendChild(adjust);
      }

      var shorter = share.latestAffordableReturn(draft);
      if (shorter) {
        var shortNote = el('p', 'share-shorter-note', '预算内最长可试算 ' + shorter.days +
          ' 天，' + shorter.row.car.name + ' 预计每人 ' + budget.money(shorter.row.each) + '。');
        var shorten = el('button', 'share-filter-adjust share-filter-alternative', '试算 ' + shorter.end + ' 还车');
        shorten.id = 'useShorterRental';
        shorten.type = 'button';
        shorten.addEventListener('click', function () {
          endInput.value = shorter.end;
          onManualEdit();
          filterInput.focus({preventScroll: true});
        });
        filterEmpty.appendChild(shortNote);
        filterEmpty.appendChild(shorten);
      }
    }

    filterInput.addEventListener('change', applyFilter);
    undoLimitBtn.addEventListener('click', function () {
      budgetInput.value = previousLimit;
      previousLimit = null;
      onManualEdit();
      filterInput.focus({preventScroll: true});
    });

    function generate() {
      try {
        urlInput.value = PUBLIC + share.encode(draft);
        output.hidden = false;
        status.textContent = '新链接已生成，可复制给同行人。';
      } catch (err) {
        status.textContent = '链接生成失败，请检查填写内容后重试。';
      }
    }

    function copyUrl() {
      var text = urlInput.value;
      if (!text) return;
      function fallback() {
        if (urlInput.value !== text || !urlInput.isConnected) return;
        urlInput.focus();
        urlInput.select();
        if (urlInput.setSelectionRange) urlInput.setSelectionRange(0, urlInput.value.length);
        status.textContent = '链接已选中，可手动复制。';
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(function () {
          if (urlInput.value === text) status.textContent = '已复制到剪贴板。';
        })['catch'](fallback);
      } else {
        fallback();
      }
    }

    /* ---------- 预算摘要（复用已渲染的 results 卡，不重复预算算法） ---------- */

    function buildSummary(snapshot) {
      // Render the outgoing snapshot using the same labels, rankings and amounts as the recipient.
      var snapshotCards = document.createElement('div');
      var calculation = share.render(snapshotCards, snapshot);
      var lines = ['租车预算估算 · ' + snapshotCards.querySelector('.share-dates').textContent];
      /* 头部上限只写一次 */
      var limitNode = snapshotCards.querySelector('.share-budget-limit');
      if (limitNode) lines.push(limitNode.textContent);
      var pairs = share.chargeGaps(calculation.rows.filter(function (row) { return row.usable; }));
      if (pairs.length) {
        lines.push('', '租车费用差额');
        pairs.forEach(function (pair) {
          var amounts = pair.amounts.map(function (amount) { return amount.label + amount.value; });
          lines.push(pair.label + '：' + amounts.join('，'));
        });
        lines.push('');
      }
      snapshotCards.querySelectorAll('[data-share-car]').forEach(function (card) {
        var fields = card.querySelectorAll('.share-each, .share-gap, .share-totals, .share-note, .share-period-delta-line, .share-period-delta-none, .share-budget-balance');
        var values = Array.from(fields, function (field) { return field.textContent; });
        var name = card.querySelector('.share-name').textContent.replace(/\s+/g, ' ').trim();
        lines.push(name + '：' + values.join(' · '));
      });
      return lines.join('\n');
    }

    function selectedBudgetCars() {
      if (chosenIds === null) return budgetCars;
      return budgetCars.filter(function (car) { return chosenIds.has(car.id); });
    }

    function renderChoices() {
      choices.replaceChildren();
      if (!budgetCars.length) {
        choices.appendChild(el('p', 'trip-hint', '当前没有符合预算的车辆。'));
        return;
      }
      budgetCars.forEach(function (car) {
        var row = currentCalculation.rows.find(function (item) { return item.car.id === car.id; });
        var label = el('label', 'trip-share-choice');
        var input = el('input');
        input.type = 'checkbox';
        input.value = car.id;
        input.checked = chosenIds === null || chosenIds.has(car.id);
        label.appendChild(input);
        label.appendChild(el('span', 'trip-choice-name', row.label));
        label.appendChild(el('span', 'trip-choice-price', '人均 ' + budget.money(row.each)));
        choices.appendChild(label);
      });
    }

    function invalidateSharing() {
      /* 每次编辑都让旧的分享反馈失效，避免异步回调写回过期内容 */
      revision += 1;
      shareSummaryBtn.disabled = true;
      budgetOnlyBtn.disabled = true;
      output.hidden = true;
      urlInput.value = '';
      status.textContent = '';
      summaryFallback.hidden = true;
      summaryTextarea.value = '';
    }

    function updateShareButtons() {
      shareSummaryBtn.disabled = !currentCalculation;
      var count = selectedBudgetCars().length;
      budgetOnlyBtn.disabled = count === 0;
      budgetOnlyBtn.textContent = (canNativeShare ? '分享选中车辆' : '复制选中车辆摘要') + '（' + count + ' 辆）';
      if (!sharePicker.hidden) {
        shareSummaryBtn.textContent = canNativeShare ? '分享全部车辆摘要' : '复制全部车辆摘要';
        forkBtn.textContent = '生成全部车辆链接';
      } else {
        shareSummaryBtn.textContent = canNativeShare ? '分享预算摘要' : '复制预算摘要';
        forkBtn.textContent = '生成我的分享链接';
      }
    }

    function isStale(token) {
      return token !== revision || !shareSummaryBtn.isConnected;
    }

    async function shareBudget(snapshot) {
      var token = ++revision;
      var url, text;
      try {
        url = PUBLIC + share.encode(snapshot);
        text = buildSummary(snapshot);
      } catch (err) {
        status.textContent = '请检查预算后重新生成摘要。';
        return;
      }
      summaryFallback.hidden = true;
      summaryTextarea.value = '';
      status.textContent = '';
      shareSummaryBtn.disabled = true;
      budgetOnlyBtn.disabled = true;
      try {
        if (canNativeShare) {
          try {
            await navigator.share({ title: '同行租车预算', text: text, url: url });
            if (!isStale(token)) status.textContent = '已打开系统分享菜单。';
            return;
          } catch (err) {
            if (isStale(token)) return;
            if (err && err.name === 'AbortError') {
              status.textContent = '已取消分享。';
              return;
            }
          }
        }

        var message = text + '\n' + url;
        try {
          await navigator.clipboard.writeText(message);
          if (!isStale(token)) status.textContent = '预算摘要和链接已复制。';
        } catch (err) {
          if (isStale(token)) return;
          summaryFallback.hidden = false;
          summaryTextarea.value = message;
          summaryTextarea.focus();
          summaryTextarea.select();
          status.textContent = '摘要和链接已选中，可手动复制。';
        }
      } finally {
        if (!isStale(token)) updateShareButtons();
      }
    }
  }

  show();
  window.addEventListener('hashchange', show);
})();
