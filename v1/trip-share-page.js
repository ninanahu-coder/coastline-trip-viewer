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

    // 同行人数
    editor.appendChild(el('h2', 'trip-editor-title', '试算我的预算'));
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

    var status = el('p', 'trip-status');
    status.setAttribute('role', 'status');
    shareBox.appendChild(status);

    editor.appendChild(shareBox);
    host.appendChild(editor);

    var results = el('div', 'trip-results');
    results.id = 'shareResults';
    host.appendChild(results);

    peopleInput.addEventListener('input', function () {
      draft.people = peopleInput.value;
      refresh();
    });

    feeInputs.forEach(function (entry) {
      entry.input.addEventListener('input', function () {
        entry.car.fees[entry.key] = entry.input.value;
        refresh();
      });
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

    refresh();

    function refresh() {
      output.hidden = true;
      urlInput.value = '';
      status.textContent = '';

      var firstError = null;
      var peopleRes = budget.validatePeople(draft.people, null);
      if (!peopleRes.ok) {
        peopleInput.setAttribute('aria-invalid', 'true');
        firstError = '同行人数：' + (peopleRes.message || '填写有误');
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

      if (firstError) {
        status.textContent = firstError;
        preview.textContent = '';
        results.replaceChildren();
        forkBtn.disabled = true;
        return;
      }

      share.render(results, draft);
      updatePreview();
      forkBtn.disabled = false;
    }

    function updatePreview() {
      var index = select ? select.selectedIndex : 0;
      var card = results.querySelectorAll('[data-share-car]')[index];
      var summary = card && (card.querySelector('.share-each') || card.querySelector('.share-note'));
      var gap = card && card.querySelector('.share-gap');
      preview.textContent = summary ? summary.textContent + (gap ? ' · ' + gap.textContent : '') : '';
    }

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
  }

  show();
  window.addEventListener('hashchange', show);
})();
