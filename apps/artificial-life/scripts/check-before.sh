#!/bin/sh
# 変更前後の一致を確かめる。使い方：sh scripts/check-before.sh 出力ファイル
out=$1; tmp=survey-out/fp$$; mkdir -p $tmp; i=0
for a in "old 20 6000" "old 11 6000" "old 7 6000" "showcase-13 26 6000" "showcase-13 7 6000" "twilight 12 6000" "meadow 3 6000" "old 11 6000 always" "old 11 6000 hungry" "old 11 6000 food"; do
  i=$((i+1)); node --experimental-strip-types --no-warnings scripts/fingerprint.ts $a > $tmp/$i &
done; wait; cat $tmp/* | sort > $out; rm -r $tmp; wc -l $out
