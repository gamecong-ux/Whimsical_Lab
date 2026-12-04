// Which verbs have a toy. Keys are verb ids from data/verbs.ts (a repeated verb's second entry is "<verb>-2").
import type { ToyDef } from '../engine/types';
import { tobu } from './tobu';
import { osu } from './osu';
import { mawasu } from './mawasu';
import { yurasu } from './yurasu';
import { nabikaseru } from './nabikaseru';
import { mekuru } from './mekuru';
import { naderu } from './naderu';
import { nobasu } from './nobasu';
import { nobasuBall } from './nobasu-ball';
import { fukuramaseru } from './fukuramaseru';
import { chigiru } from './chigiru';
import { maku } from './maku';
import { suikomu } from './suikomu';
import { waru } from './waru';
import { horu } from './horu';
import { terasu } from './terasu';
import { korogaru } from './korogaru';
import { hiku } from './hiku';
import { otosu } from './otosu';
import { furu } from './furu';
import { hazumaseru } from './hazumaseru';
import { furuwaseru } from './furuwaseru';
import { oru } from './oru';
import { tsubusu } from './tsubusu';
import { hagasu } from './hagasu';
import { nageru } from './nageru';
import { atsumeru } from './atsumeru';
import { makitoru } from './makitoru';
import { tsumu } from './tsumu';
import { sosogu } from './sosogu';
import { mazeru } from './mazeru';
import { kooru } from './kooru';
import { suberu } from './suberu';
import { ukaseru } from './ukaseru';
import { shizumeru } from './shizumeru';
import { uragaesu } from './uragaesu';
import { hatameku } from './hatameku';
import { tatamu } from './tatamu';
import { kusuguru } from './kusuguru';
import { tsuku } from './tsuku';
import { nigiru } from './nigiru';
import { chirasu } from './chirasu';
import { tsuru } from './tsuru';
import { sukuu } from './sukuu';
import { tataku } from './tataku';
import { kudaku } from './kudaku';
import { shiboru } from './shiboru';
import { tokeru } from './tokeru';
import { oyogu } from './oyogu';
import { tadayou } from './tadayou';
import { hineru } from './hineru';
import { hiraku } from './hiraku';
import { hirogeru } from './hirogeru';
import { hasamu } from './hasamu';
import { mageru } from './mageru';
import { nuku } from './nuku';
import { kiru } from './kiru';
import { egaku } from './egaku';
import { tarasu } from './tarasu';
import { moeru } from './moeru';
import { sodatsu } from './sodatsu';
import { fukitobasu } from './fukitobasu';
import { hikiyoseru } from './hikiyoseru';
import { anaakeru } from './anaakeru';

export const TOYS: Record<string, ToyDef> = {
  跳ぶ: tobu,
  押す: osu,
  回す: mawasu,
  揺らす: yurasu,
  なびかせる: nabikaseru,
  めくる: mekuru,
  なでる: naderu,
  伸ばす: nobasuBall,
  '伸ばす-2': nobasu,
  膨らませる: fukuramaseru,
  ちぎる: chigiru,
  撒く: maku,
  吸い込む: suikomu,
  割る: waru,
  掘る: horu,
  照らす: terasu,
  // 2nd batch
  転がる: korogaru,
  引く: hiku,
  落とす: otosu,
  振る: furu,
  弾ませる: hazumaseru,
  震わせる: furuwaseru,
  折る: oru,
  潰す: tsubusu,
  剥がす: hagasu,
  投げる: nageru,
  集める: atsumeru,
  巻き取る: makitoru,
  積む: tsumu,
  注ぐ: sosogu,
  混ぜる: mazeru,
  凍る: kooru,
  // 3rd batch
  滑る: suberu,
  浮かせる: ukaseru,
  沈める: shizumeru,
  裏返す: uragaesu,
  はためく: hatameku,
  畳む: tatamu,
  くすぐる: kusuguru,
  突く: tsuku,
  握る: nigiru,
  散らす: chirasu,
  釣る: tsuru,
  すくう: sukuu,
  叩く: tataku,
  砕く: kudaku,
  絞る: shiboru,
  溶ける: tokeru,
  // 4th batch
  泳ぐ: oyogu,
  漂う: tadayou,
  ひねる: hineru,
  開く: hiraku,
  広げる: hirogeru,
  挟む: hasamu,
  曲げる: mageru,
  抜く: nuku,
  切る: kiru,
  描く: egaku,
  垂らす: tarasu,
  燃える: moeru,
  育つ: sodatsu,
  吹き飛ばす: fukitobasu,
  引き寄せる: hikiyoseru,
  穴を開ける: anaakeru,
};

/**
 * Toys still being worked on (verb ids). They are hidden from the public list and only show in
 * debug mode (local dev server, or the page opened with ?debug). Remove an id once it is approved.
 */
export const IN_DEV = new Set<string>([]);
