/* 導覽列「詳細資訊」下拉選單
   滑鼠：移上去就打開（CSS :hover）；觸控／鍵盤：點一下按鈕打開、再點一下或點外面、按 Esc 關掉 */
(function () {
  document.querySelectorAll('.nav-drop').forEach(function (drop) {
    var btn = drop.querySelector('.nav-drop-btn');
    if (!btn) return;
    function set(open) {
      drop.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      set(!drop.classList.contains('is-open'));
    });
    document.addEventListener('click', function (e) {
      if (!drop.contains(e.target)) set(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { set(false); }
    });
    drop.addEventListener('mouseleave', function () { set(false); });
  });
})();
