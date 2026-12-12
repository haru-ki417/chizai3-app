"""スマホ幅のブラウザーで開き、学科・実技の練習、範囲チェック、模擬試験、まとめ、記録の引き継ぎ、オフライン起動まで通るか確かめる。

使い方: pip install playwright && playwright install chromium
        python3 tests/smoke.py            （CHROME_PATH で使うブラウザーを指定できる）
"""
import functools, http.server, os, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
handler = functools.partial(Quiet, directory=ROOT)
server = socketserver.TCPServer(("127.0.0.1", 0), handler)
port = server.server_address[1]
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://localhost:{port}/"
KEY = "chizai3_v1"

failed = []
def check(cond, msg):
    print(("  OK  " if cond else "  NG  ") + msg)
    if not cond: failed.append(msg)

def answer_right(page):
    page.click('#quiz .choice[data-i="%d"]' % page.evaluate("set[idx].a"))

with sync_playwright() as p:
    opts = {"executable_path": os.environ["CHROME_PATH"]} if os.environ.get("CHROME_PATH") else {}
    browser = p.chromium.launch(**opts)
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.goto(url)
    nf = page.evaluate("FIELDS.length")
    check(page.locator(".fbox").count() == nf, f"学習ホームに {nf} 分野が並ぶ")
    check("2026年9月1日" in page.inner_text("#home"), "ホームに法令基準日が出る")
    page.evaluate("navigator.serviceWorker.ready")
    time.sleep(1)

    # 学科10問
    page.click("text=学科10問")
    check(page.locator("#quiz .choice").count() == 3, "学科は3択で出る")
    page.click("#quiz .choice >> nth=0")
    check(page.locator("#quiz .exp").count() == 1, "答えると解説が出る")
    for _ in range(9):
        page.click("#nx"); page.click("#quiz .choice >> nth=0")
    page.click("#nx")
    check(page.locator("#quiz .score").inner_text().endswith("/ 10"), "10 問解くと結果が出る")
    page.click("#quiz >> text=戻る")

    # 実技：事例3題。事例文が出て、同じ事例の設問が続けて出る
    page.click("text=実技 事例3題")
    check(page.locator("#quiz details.case").count() == 1, "実技は事例文と一緒に出る")
    s = page.evaluate("set.map(q=>q.ci)")
    blocks = [s[0]] + [b for a, b in zip(s, s[1:]) if a != b]
    check(len(set(blocks)) == len(blocks) == 3, "同じ事例の設問がまとまって出る（3事例）")
    check(page.evaluate("set.every((q,i)=>i===0||set[i-1].ci!==q.ci||set[i-1].si<q.si)"), "事例の中は設問の順に出る")
    n = page.evaluate("set.length")
    ox_seen = g_seen = False
    for i in range(n):
        q = page.evaluate("({ox:set[idx].ox,g:set[idx].g})")
        if q["ox"]:
            ox_seen = True
            check(page.locator("#quiz .oxrow .choice").count() == 2, "○×は2つのボタン") if i < 3 else None
        if q["g"]: g_seen = True
        answer_right(page)
        check(page.locator("#quiz .choice.ok").count() == 1 and page.locator("#quiz .exp.ok").count() == 1, f"実技 {i+1}問目：正解を選ぶと正解になる") if i < 2 else None
        page.click("#nx")
    check(page.locator("#quiz .score").inner_text() == f"{n} / {n}", "正解を選び続けると満点")
    page.click("#quiz >> text=戻る")

    # 分野別の実技・期間ドリル
    page.click(".fbox >> nth=3 >> .fbtn >> nth=1")
    check(page.locator("#quiz .meta").inner_text().startswith("実技・著作権法"), "分野別の実技が開く")
    page.click("#quiz >> text=やめる")
    page.click("text=期間・数字ドリル")
    check(page.evaluate("set.every(q=>q.n)") and page.evaluate("set.length") == 10, "期間・数字ドリルが10問出る")
    page.click("#quiz .choice >> nth=1")
    page.click("#quiz >> text=やめる")

    # 未回答・間違い
    un_before = page.evaluate("lists({}).un.length")
    wr = page.evaluate("lists({}).wr.length")
    check(un_before == page.evaluate("ITEMS.length") - page.evaluate("Object.keys(S.st).length"), "未回答の数が解いた数と合う")
    check(wr > 0, "間違えた問題が数えられる")
    page.click("#home .cnt >> nth=1")
    m = page.evaluate("set.length")
    check(m == min(20, wr), f"間違いだけで {wr} 問（最大20）が出る")
    for i in range(m):
        answer_right(page); page.click("#nx")
    check(page.evaluate("lists({}).wr.length") == max(0, wr - 20), "正解すると間違えた問題から外れる")
    page.click("#quiz >> text=戻る")
    page.click(".fbox >> nth=0 >> .chip >> nth=0")
    check(page.locator("#quiz .meta").inner_text().split("・")[1].startswith("特許法"), "分野ごとに未回答だけ解ける")
    page.click("#quiz .choice >> nth=0")
    page.click("#quiz >> text=やめる")
    check(page.evaluate("lists({}).un.length") == un_before - 1, "答えると未回答が減る")

    # チェック
    page.click("#home >> text=学科10問")
    page.click("#quiz .mark")
    check(page.locator("#quiz .mark.on").count() == 1, "☆ を押すとチェックが付く")
    page.click("#quiz >> text=やめる")
    page.click("#home >> text=実技 事例3題")
    page.click("#quiz .mark"); page.click("#quiz .mark"); page.click("#quiz .mark")
    check(page.evaluate("Object.keys(S.mk).length") == 2, "もう一度押すと外れる・付け直せる")
    page.click("#quiz >> text=やめる")
    check("★チェック\n2" in page.locator("#home .cnt >> nth=2").inner_text(), "ホームにチェックした数が出る")
    page.click("#home .cnt >> nth=2")
    check(page.locator("#quiz .meta span >> nth=1").inner_text() == "1 / 2", "チェックした問題だけが出る")
    for i in range(2):
        answer_right(page); page.click("#nx")
    page.click("#quiz >> text=チェックを外す")
    check(page.evaluate("Object.keys(S.mk).length") == 0, "正解した問題のチェックをまとめて外せる")
    page.click("#quiz >> text=戻る")

    # 範囲チェック
    page.click(".tab[data-v=topics]")
    n_topics = page.locator(".trow").count()
    check(n_topics == page.evaluate("TOPICS.length"), f"範囲チェックに全項目（{n_topics}）が並ぶ")
    page.click(".trow >> nth=4")
    check(page.locator("#topic h3", has_text="要点").count() == 1, "項目を開くと要点が出る")
    page.click("#topic >> text=この項目をすべて解く")
    t = page.evaluate("last.tid")
    check(page.evaluate(f"set.every(q=>q.t==='{t}')") and page.evaluate("set.length") == page.evaluate(f"ITEMS.filter(q=>q.t==='{t}').length"), "項目の問題がすべて出る")
    page.click("#quiz >> text=やめる")

    # 模擬試験（学科）：途中で閉じても再開できる
    page.click(".tab[data-v=mockhome]")
    page.click("text=学科の模擬試験を始める")
    check(page.locator(".mhead").inner_text().startswith("学科 1/30"), "学科の模擬試験が 30 問で始まる")
    check(page.locator(".mtime").inner_text() in ("45:00", "44:59"), "制限時間は 45 分")
    byf = page.evaluate("(()=>{const o={};S.cur.qs.forEach(id=>{const f=IT[id].f;o[f]=(o[f]||0)+1});return FIELDS.every(f=>o[f.id]===f.m)})()")
    check(byf, "分野ごとの問題数が配分どおり")
    check(page.locator("#mock .exp").count() == 0, "模擬試験の途中は解説を出さない")
    for i in range(30):
        a = page.evaluate("IT[S.cur.qs[S.cur.idx]].a")
        page.click(f'#mock .choice[data-i="{a if i < 25 else (a+1)%3}"]')
        if i < 29: page.click("text=次 →")
    page.reload()
    page.click(".tab[data-v=mockhome]")
    check(page.locator("text=続きから").count() == 1, "閉じても模擬試験の続きから再開できる")
    page.click("text=続きから")
    page.click("text=問題の一覧・提出")
    page.click("#msub"); page.click("#msub")
    check(page.locator("#mock .score").inner_text().startswith("25"), "25問正解なら 25 / 30")
    check("合格ライン到達" in page.inner_text("#mock"), "21問以上で合格ライン到達")
    check(page.locator("details.rev").count() == 30, "30 問の見直しが出る")
    page.click("details.rev >> nth=0")
    page.click("details.rev >> nth=0 >> .mark")
    check(page.evaluate("Object.keys(S.mk).length") == 1, "見直しからチェックできる")
    page.click("text=模試のページへ")

    # 模擬試験（実技）
    page.click("text=実技の模擬試験を始める")
    check(page.locator(".mhead").inner_text().startswith("実技 1/30"), "実技の模擬試験が 30 問で始まる")
    byf = page.evaluate("(()=>{const o={};S.cur.qs.forEach(id=>{const f=IT[id].f;o[f]=(o[f]||0)+1});return FIELDS.every(f=>o[f.id]===f.mj)})()")
    check(byf, "実技も分野ごとの問題数が配分どおり")
    check(page.evaluate("S.cur.qs.every((id,i,a)=>i===0||IT[a[i-1]].ci!==IT[id].ci||IT[a[i-1]].si<IT[id].si)"), "実技の模試は事例ごとにまとまっている")
    check(page.locator("#mock details.case").count() == 1, "実技の模試にも事例文が出る")
    for i in range(30):
        a = page.evaluate("IT[S.cur.qs[S.cur.idx]].a")
        page.click(f'#mock .choice[data-i="{a if i < 15 else 9}"]') if i < 15 else None
        if i < 29: page.click("text=次 →")
    page.click("text=問題の一覧・提出")
    page.click("#msub"); page.click("#msub")
    check(page.locator("#mock .score").inner_text().startswith("15"), "実技 15 問正解なら 15 / 30")
    check("あと 6問" in page.inner_text("#mock"), "合格ラインまでの残りの問題数が出る")
    check(page.locator(".case-rev").count() >= 7, "見直しにも事例文が出る")
    page.click("text=模試のページへ")
    check(page.locator(".trend").count() == 2, "学科・実技それぞれの記録が残る")

    # まとめ
    page.click(".tab[data-v=summary]")
    check(page.locator("#summary table").count() >= 3, "期間・比較の表が出る")
    page.click(".subtabs button >> nth=1")
    check("当然対抗" in page.inner_text("#summary") or "対抗" in page.inner_text("#summary"), "まぎらわしい点の表が出る")
    page.click(".subtabs button >> nth=2")
    check("2026年9月1日" in page.inner_text("#summary"), "法改正・基準日のページが出る")

    page.click(".tab[data-v=home]")
    saved = page.evaluate(f"Object.keys(JSON.parse(localStorage.getItem('{KEY}')).st).length")
    check(saved > 0, "成績が端末に保存される")
    check("今日の復習（0問）" not in page.inner_text("#home"), "間違えた問題が今日の復習に入る")
    check(page.locator("#home .big-num.muted").count() < 2, "解いた問題が増えると推定の正答率が出る")

    # 記録の引き継ぎ
    page.click("text=記録の引き継ぎ・控え")
    page.click("#bk")
    code = page.input_value("#bkt")
    check(len(code) > 20, "記録の引き継ぎでコードが作れる")
    page.click("#backup >> text=← 学習へ")
    page.click("text=成績をリセット"); page.click("text=成績をリセット")
    check(page.evaluate(f"Object.keys(JSON.parse(localStorage.getItem('{KEY}')).st).length") == 0, "リセットで記録が消える")
    page.click("text=記録の引き継ぎ・控え")
    page.fill("#bkt", "こわれたコード")
    page.click("#rd")
    check("読み込めませんでした" in page.inner_text("#bkm"), "こわれたコードは読み込まない")
    page.fill("#bkt", code)
    page.click("#rd")
    check(page.evaluate(f"Object.keys(JSON.parse(localStorage.getItem('{KEY}')).st).length") == 0, "1 回押しただけでは記録を置き換えない")
    page.click("#rd")
    check(page.evaluate(f"Object.keys(JSON.parse(localStorage.getItem('{KEY}')).st).length") == saved, "コードを読み込むと記録が元に戻る")
    page.click(".tab[data-v=home]")

    ctx.set_offline(True)
    server.shutdown()
    page.reload()
    check(page.locator(".fbox").count() == nf, "オフラインでも開ける")
    page.click("text=実技 事例3題")
    check(page.locator("#quiz .qtext").count() == 1, "オフラインでも実技が出る")

    check(not errors, "スクリプトのエラーがない" + (f": {errors}" if errors else ""))
    browser.close()

print("\n失敗 %d 件" % len(failed) if failed else "\nすべて OK")
sys.exit(1 if failed else 0)
