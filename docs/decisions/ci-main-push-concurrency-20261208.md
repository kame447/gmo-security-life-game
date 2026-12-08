# main への push の CI は、待機中の古い run だけを取り消す

2026-12-08

## 決定

`ci.yml` と `e2e.yml` の concurrency group を、push のときはブランチ単位（`github.ref`）にする。PR は従来どおり PR 番号単位で、`cancel-in-progress` も PR のときだけ true とする。

GitHub の concurrency の仕様により、同じ group で実行中の run は最後まで走り、待機中の run は最新の 1 本だけが残る（古い待機中の run は cancelled になる）。実行中の main の run は止めない。

## 理由

group が `run_id` ごとに別だったため、main への push の run は取り消されなかった。2026-12-08 の 07:15〜09:30 UTC に約 30 本のマージが続き、main の push run が積み上がった（queued 18、in_progress 15）。281c91b2 以降の main の commit は 1 時間以上 queued のままで、PR の CI もその後ろで遅れた。

## 失うもの

途中の main の commit は個別には検証されない。ただし各 PR は最新の HEAD で CI を通してからマージするため、PR 単位の検証は残る。main の最新の commit は、取り消されずに必ず検証される。

## 戻し方

両 workflow の group の `github.ref` を `github.run_id` に戻す。ジョブの中身、タイムアウト、シャード、他の workflow は変更していない。
