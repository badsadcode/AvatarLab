import type { Human } from './human';
import type { BlockHuman } from './block';
/** either body foundation; both expose the same surface API */
export type AnyHuman = Human | BlockHuman;
