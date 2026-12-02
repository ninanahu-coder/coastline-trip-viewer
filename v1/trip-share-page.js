(function () {
  'use strict';
  var host = document.getElementById('sharedTrip');
  function show() {
    try {
      window.coastTripShare.render(host, window.coastTripShare.decode(location.hash));
    } catch (error) {
      host.textContent = '无法读取这份预算，请让分享人重新复制完整链接。';
    }
  }
  show();
  window.addEventListener('hashchange', show);
})();
