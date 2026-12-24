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
export { CLIP, CLIPS, mirrored } from './clipkit';

export const CLIP_CATS = ['Locomotion', 'Idle', 'Everyday', 'Social', 'Two people', 'Rest', 'Carry & doors', 'Work', 'Survival', 'Traversal', 'Swimming', 'Boat', 'Ride & drive', 'Bikes & skates', 'Melee', 'Firearms', 'Magic', 'Injured & reactions', 'Creatures', 'Sports', 'Flight', 'Powers'];
/** which clip shows a freshly generated character off best */
export function suggestClip(hold: string | undefined, tags: string): string { if (hold === 'gun') return 'rifle_idle'; if (hold === 'pistol') return 'pistol_aim'; if (hold === 'bow') return 'bow_aim'; if (/zombie|infected|undead/.test(tags)) return 'idle_zombie'; if (hold === 'two') return 'great_idle'; if (hold === 'one') return 'sword_idle'; return 'idle'; }
