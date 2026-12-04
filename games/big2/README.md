# 大老二（big2）正式遊戲模組

入口：店內「大老二」→ 練習或包廂。`index.html` 只登記 `GAMES.big2`（`files:[{src:'games/big2/game.mjs',mod:1}]`）；選到才載入程式、樣式，牌面 import `games/c13/cards.mjs` 的 `cardFace`（`faceId()` 把大老二的牌號換成十三支的牌號）。小樣 `proto/big2/` 保留不動，three.js 牌桌沒有沿用。

## 檔案

- `engine.mjs`：純規則，不碰 DOM。牌號＝點數×4＋花色（點數 3…K A 2＝0…12，花色 ♣♦♥♠＝0…3），牌號越大單張越大，0＝梅花 3。`classify`（牌型）、`beats`（能不能壓）、`whyNot`（不能出的原因）、`combos`／`legalPlays`（合法出牌）、`deal`、`penalty`／`scoreHand`（計分）、`redact`、AI（`profileFor`、`partition`、`choose`）。
- `game.mjs`：接殼（`Object.assign(GAMES.big2,{…})`、`GAME_AI.big2`）與畫面。
- `style.css`：`b2-` 前綴。
- `engine.test.mjs`、`simulate.mjs`、`stats.mjs`（實測結果）。

## 狀態（全在 `G`，房主權威）

`b2Hands`（四家手牌）、`b2Turn`（輪到誰）、`b2Top`（桌上要壓的那手 `{s,cards,t}`，`null`＝自由出牌）、`b2Prev`（上一手，畫面淡出）、`b2Lead`、`b2Pass`（這一輪誰 PASS 過）、`b2First`（還沒出梅花 3）、`b2Out`（出過的牌，公開）、`b2Deadline`、`b2NextAt`、`hand`、`stat`（每座位 `[出完局數, 炸彈次數, 單局最多贏]`）、`res`（`{w,p,pts,d}`）。房主自用：`b2BotAt`、`b2ClockAt`（不送出）。

玩家：`act(seat,{t:'play',gid,hand,cards})`、`{t:'pass',gid,hand}`。房主檢查：輪到他、`gid`／局數相符、牌是他的、牌型合法、壓得過、第一手含梅花 3、自由出牌不能 PASS。其他三家都 PASS（輪回最後出牌的人）就重新自由出牌。

`redact` 是白名單：牌局中別家手牌換成同張數的 `-1`；出過的牌、桌面、PASS 公開；一局結束後公開四家剩牌與 `res`。未知欄位不會送出。`redactPresence` 會把客人 presence 裡的 `play` 動作從其他收件者那份拿掉（被拒收的出牌會露出還在手上的牌），房主仍收得到原始動作；收下的出牌透過 `b2Top`／`b2Prev`／`b2Out` 公開。`act` 的 `cards` 必須是 1–5 張、不重複、0–51 的整數，不轉型，不合格直接拒收。舊 artifact 公開 presence 模式（`R&&!R.setG`）不開大老二連線桌（同十三支）。

## 規則與帳本

- 牌型：單張、對子、順子、葫蘆、鐵支（4＋1）、同花順；不出三條、同花。同張數才能壓；五張：順子＜葫蘆＜鐵支＜同花順。鐵支、同花順是炸彈，壓任何牌型；同花順＞鐵支。
- 順子不繞圈（JQKA2 不算）；23456＞A2345＞10JQKA＞…＞34567，同形狀比最大那張（A2345、23456 是那張 2）的花色。
- PASS 過，同一輪輪到時能壓還是可以出。有人出完這局就結束。
- 計分：輸家每剩 1 張 1 分；8–9 張 ×2、10–12 張 ×3、13 張 ×4；手上有 2 再 ×2；贏家收總和。1 分＝`cfg().b`，每局只呼叫一次 `settle(d)`，四家總和 0。
- 期限是絕對時間：只有暫停（`G.pz`）恢復、或房主兩拍間隔超過 5 秒（切背景、頁面凍結）才重給整段時間，一般慢拍照原期限逾時。
- 設定：4／8 局、底 20／50／100、出牌 15／20／30 秒；入座門檻底×60。逾時：自由出牌出最小的單張（第一手梅花 3），否則 PASS。託管、斷線、空位由房主用該座位角色的 AI 打。
- 下一局走殼的 `act({t:'next'})`／`G.rdy`：連線全體真人準備就開，否則 15 秒（從結算出現起算）自動開；單機按了就開，託管會自己續局。戰績 `g:'big2'`，`histStats`＝`stat`。

## AI

只看自己的牌、`b2Out`、各家剩張數。先 `partition` 把手牌拆成最多兩組五張＋對子＋單張（組數少、低單張少為優），再出：能一手出完就出完；有人剩 1 張時不出小單張、跟單張就出最大的；兩組時先出沒人壓得過的那組；跟牌優先用拆好的組合裡最小壓得過的。`TRAIT` 換算：`agg` 越高越肯拆牌搶出牌權、`risk` 越高越早丟老二與炸彈、`pat` 越高老二／炸彈留越久、`whim` 偶爾亂出（每手約 whim×8%，有人剩 1 張時不亂出）。

`simulate.mjs`：固定種子 20261204，500 副牌，每位角色輪流坐四個位置對三位中性 AI，看每局平均得分，前三 A、中三 B、後二 C（同分取較高等級）。結果寫進 `stats.mjs`（`avg` 每局平均、`win` 出完率、`big` 剩 8 張以上的比率）；介紹頁顯示「出完率／大輸率」。

## 驗證

```sh
node games/big2/engine.test.mjs
node games/big2/simulate.mjs 500
cd test    # 先照 CLAUDE.md「測試」重做 test.html、real.html
~/.venvs/mjtest/bin/python big2.py big2
```

`test/big2.py`：755×395／844×390 選桌、房間、輪到我（有選牌）、別人出牌、炸彈、結算、整場結束截圖與版面檢查；房主驗證（沒梅花 3、自由出牌 PASS、不是他的回合、別人的牌、三條、對子壓單張、逾時、凍結後重給時間）；練習打完整場（錢包＝帳本、戰績 `g:'big2'`、沒載 `tiles.js`／`table3d.js`）；兩人網路包廂（客人只看到自己的牌、能 PASS 能出牌、準備機制）；WebKit 牌桌。程式與 UI：Claude（Anthropic）。
