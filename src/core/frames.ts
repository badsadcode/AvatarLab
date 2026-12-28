/**
 * Proportions that belong to a body from nightmares.ts or aliens.ts and not to a slider: arms down to the shins, legs like a spider's. body.ts adds them to the sliders `prop`,
 * so those keep their full range from there. Same units: 1 is the end of a slider, and here a value may go past it.
 * A table of its own because body.ts needs it before there is a body to build anything on.
 */
export const FRAMES: Record<string, Record<string, number>> = {
  gauntbody: { armLen: 1.25, legLen: 0.5, handSize: 1.0, headSize: -0.55, neckLen: 0.7, footSize: 0.3, shoulderW: -0.1 },
  boulderbody: { armLen: 1.5, legLen: -0.8, handSize: 1.7, headSize: -0.45, neckLen: -1.2, footSize: 0.8, shoulderW: 1.7, hipW: 0.7 },
  spiderbody: { legLen: -1.7, headSize: -0.6, neckLen: -0.6 },
  batbody: { armLen: 1.5, legLen: -1.0, handSize: -0.4, headSize: -0.1, footSize: -0.2, shoulderW: -0.2, torsoLen: 0.2 },
  bogbody: { armLen: 1.2, legLen: -0.3, handSize: 1.2, headSize: -0.3, neckLen: -0.4, footSize: 0.3, shoulderW: 0.2 },
  mawbody: { torsoLen: -1.3, legLen: -1.3, headSize: -0.2, neckLen: -0.6 },
  houndbody: { armLen: 1.6, legLen: 0.3, handSize: 0.5, headSize: -0.1, neckLen: 0.9, footSize: 1.3, torsoLen: 1.0, shoulderW: -0.5, hipW: -0.4 },
  fungusbody: { armLen: 1.0, legLen: 0, handSize: 0.7, headSize: -0.4, neckLen: -0.3, footSize: 0.6 },
  beetlebody: { legLen: -1.7, headSize: -0.6, neckLen: -0.6 },
  stalkerbody: { armLen: 1.3, legLen: 0.9, handSize: 0.8, headSize: -0.3, neckLen: 0.5, footSize: 0.3, shoulderW: 0 },
  reaperbody: { legLen: -1.3, headSize: -0.6, neckLen: -0.6 },
  starbody: { legLen: -0.6, headSize: -0.2, neckLen: -0.6 },
  toadbody: { armLen: 0.2, legLen: -0.6, handSize: 1.4, headSize: 1.1, neckLen: -1.6, footSize: 0.6, shoulderW: 0.9, hipW: 0.8, torsoLen: 0.4 },
  pterobody: { armLen: 1.6, legLen: -0.8, handSize: -0.4, headSize: -0.5, neckLen: 2.2, footSize: -0.2, shoulderW: -0.2, torsoLen: 0.2 },
  behemothbody: { armLen: 1.0, legLen: -0.5, handSize: 1.7, headSize: 0.2, neckLen: -0.8, footSize: 0.8, shoulderW: 1.4, hipW: 0.6, torsoLen: 0.5 },
  striderbody: { legLen: -0.3, headSize: -0.6, neckLen: -0.6 },
  wormbody: { legLen: -1.7, headSize: -0.6, neckLen: -0.6 },
  riftbody: { armLen: 1.6, legLen: 0.3, handSize: 0.5, headSize: -0.2, neckLen: 1.1, footSize: 1.3, torsoLen: 1.0, shoulderW: -0.5, hipW: -0.4 },
  podbody: { legLen: -1.2, headSize: -0.6, neckLen: -0.6 },
  wardenbody: { armLen: 0.8, legLen: 0.6, handSize: 0.7, headSize: -0.4, neckLen: 0.1, footSize: 0.4, shoulderW: 0.8 },
  antlerbody: { armLen: 1.9, legLen: 1.2, handSize: 1.1, headSize: -0.8, neckLen: 0.8, footSize: 0.5, shoulderW: 0 },
};
/** the frame of the body this character has, if it has one of these */
export const frameProps = (features: { type: string }[]) => { for (const x of features) if (FRAMES[x.type]) return FRAMES[x.type]; return null; };
