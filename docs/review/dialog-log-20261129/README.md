# 会話中の履歴確認（#85）

通常会話中と選択肢表示中に「かいわ」/ L で履歴を開く。閉じると台詞・選択カーソルが元の状態に戻り、履歴表示中にキー操作で回答が確定したり会話が進んだりしない。

PC・スマホ縦の実ブラウザ検証に成功。手順は `game/scripts/e2e-dialog-log-during-dialog.mjs`。表示済みの台詞だけを記録する従来のセッション内履歴を維持し、永続保存は追加しない。

- [PC・会話履歴](desktop-conversation.png)
- [PC・選択肢表示中の履歴](desktop-choice-history.png)
- [PC・選択肢に復帰](desktop-resumed-choice.png)
- [スマホ縦・選択肢表示中の履歴](portrait-choice-history.png)
- [スマホ縦・選択肢に復帰](portrait-resumed-choice.png)
