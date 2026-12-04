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
};
