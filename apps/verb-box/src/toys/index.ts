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
  // 2nd batch (in development)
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
};

/**
 * Toys still being worked on (verb ids). They are hidden from the public list and only show in
 * debug mode (local dev server, or the page opened with ?debug). Remove an id once it is approved.
 */
export const IN_DEV = new Set<string>([
  '転がる', '引く', '落とす', '振る', '弾ませる', '震わせる', '折る', '潰す',
  '剥がす', '投げる', '集める', '巻き取る', '積む', '注ぐ', '混ぜる', '凍る',
]);
