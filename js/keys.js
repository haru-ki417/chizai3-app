// パソコンのキーボードで操作する
//  問題：1〜9 で選択肢を選ぶ、Enter／スペースで「次の問題」
//  模試：1〜9 で選ぶ、← → で前後の問題
//  電卓：C で開く／閉じる。開いているときは数字・+ - * / ^ ( ) . がそのまま打てて、Enter で計算、Backspace で1字消す、Esc で閉じる
(function(){
  "use strict";
  if (typeof document === "undefined") return;  // テスト（node）で読み込まれたときは何もしない
  const shown = el => !!el && !el.classList.contains("hide") && el.getClientRects().length > 0;
  const typing = t => t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
  const calcMap = {"-":"−","*":"×","/":"÷","x":"×","Enter":"=","=":"=","Backspace":"←","Delete":"C"};

  function clickCalc(k){
    const b = [...document.querySelectorAll("#calc [data-k]")].find(x => x.dataset.k === k);
    if (b) { b.click(); return true; }
    return false;
  }

  document.addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const calc = document.getElementById("calc");
    const calcOn = shown(calc);

    if (calcOn && !typing(e.target)) {
      if (e.key === "Escape" || e.key === "c" || e.key === "C") { if (typeof calcClose === "function") calcClose(); e.preventDefault(); return; }
      const k = calcMap[e.key] || e.key;
      if (k.length <= 2 && clickCalc(k)) { e.preventDefault(); return; }
    }
    if (typing(e.target)) return;

    if ((e.key === "c" || e.key === "C") && calc && typeof calcOpen === "function") { calcOpen(); e.preventDefault(); return; }

    const quiz = document.getElementById("quiz"), mock = document.getElementById("mock");
    const scope = shown(quiz) ? quiz : shown(mock) ? mock : null;
    if (!scope) return;

    if (/^[1-9]$/.test(e.key)) {
      const cs = [...scope.querySelectorAll(".choice")].filter(b => b.getClientRects().length);
      const b = cs[+e.key - 1];
      if (b && !b.disabled) { b.click(); e.preventDefault(); }
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      // Tab キーで選んだボタンがあるときは、そのボタンを押す（ブラウザーの動きのまま）
      const t = e.target;
      if (t && t.tagName === "BUTTON" && !t.disabled && t.getClientRects().length && t.matches(":focus-visible")) return;
      const nx = scope.querySelector("#nx");
      if (nx && !nx.disabled) { nx.click(); e.preventDefault(); }
      return;
    }
    if (scope === mock && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      const want = e.key === "ArrowLeft" ? "← 前" : "次 →";
      const b = [...mock.querySelectorAll("button")].find(x => x.textContent.trim() === want);
      if (b && !b.disabled) { b.click(); e.preventDefault(); }
    }
  });
})();
