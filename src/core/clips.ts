/** The animation library. Each file registers its clips when it loads; the order here is the order in the browser. */
import './clips-basic';
import './clips-move';
import './clips-life';
import './clips-action';
import './clips-undead';
import './clips-sport';
import './clips-air';
import './clips-rage';
import './clips-wheels';
import './clips-pair';
import './clips-medieval';
import './clips-eldritch';
import './clips-village';
import './clips-ship';
import './clips-nightmares';
import './clips-aliens';
import './clips-guns';
import './clips-portguns';
import './clips-animals';
import { CLIPS } from './clipkit';
import { MINE } from './tweak';
export { CLIP, CLIPS, mirrored } from './clipkit';
import { OPEN_HANDED as OPEN_ELDRITCH } from './clips-eldritch';
import { OPEN_HANDED as OPEN_VILLAGE } from './clips-village';
import { OPEN_HANDED as OPEN_SHIP } from './clips-ship';
import { OPEN_HANDED as OPEN_ANIMAL } from './clips-animals';
/** clips where whatever the character carries is put away */
export const OPEN_HANDED = new Set([...OPEN_ELDRITCH, ...OPEN_VILLAGE, ...OPEN_SHIP, ...OPEN_ANIMAL]);

export const CLIP_CATS = ['Locomotion', 'Idle', 'Everyday', 'Social', 'Two people', 'Tavern & court', 'Music & stage', 'Rest', 'Carry & doors', 'Work', 'Farm & village', 'Animals', 'Village trades', 'Survival', 'Traversal', 'Swimming', 'Ships & boats', 'Ride & drive', 'Bikes & skates', 'Melee', 'Firearms', 'Archery', 'Magic', 'Rituals', 'Injured & reactions', 'Creatures', 'Eldritch', 'Nightmares', 'The hive', 'Sports', 'Flight', 'Powers'];
/** the groups there is something in; somebody's own animations come first */
export const catsNow = () => (CLIPS.some(c => c.from) ? [MINE, ...CLIP_CATS] : CLIP_CATS);
/** bodies of nightmares.ts and aliens.ts that would look silly standing like a person */
const OWN: Record<string, string> = { ghastling: 'gaunt_idle', boulderbrute: 'brute_idle', nightspider: 'spider_idle', screecher: 'bat_hover', bogshambler: 'bog_idle', thegulp: 'maw_idle', spinehound: 'hound_idle', sporewalker: 'spore_idle', antlerhorror: 'lank_idle',
  bunkerbeetle: 'spider_idle', creststalker: 'lank_idle', acidreaper: 'spider_idle', starfloater: 'star_float', stalktoad: 'toad_idle', needlewing: 'bat_hover', emberhemoth: 'behemoth_idle', capstrider: 'spider_idle', gulletworm: 'worm_idle', rifthound: 'hound_idle', podnest: 'pod_idle', bladewarden: 'warden_idle' };
/** which clip shows a freshly generated character off best */
export function suggestClip(hold: string | undefined, tags: string): string { if (hold === 'gun') return 'rifle_idle'; if (hold === 'pistol') return 'pistol_aim'; if (hold === 'bow') return 'bow_aim'; const own = OWN[tags.split(' ')[0]]; if (own) return own; if (/^(banshee|wraith|mare)\b/.test(tags)) return 'eld_hover'; if (/zombie|infected|undead|aptrgangr|^mummy/.test(tags)) return 'idle_zombie'; if (/^deepone/.test(tags)) return 'fish_idle'; if (/^(starspawn|fleshhorror|drownedhulk|cephalopod|possessedhost)/.test(tags)) return 'eld_idle'; if (/^facelesswatcher/.test(tags)) return 'watcher_still'; if (/^voidherald/.test(tags)) return 'eld_hover'; if (hold === 'two') return 'great_idle'; if (hold === 'one') return 'sword_idle'; return 'idle'; }
