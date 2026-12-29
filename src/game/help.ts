import type { Rules } from '../core/rules';
import { FIXED_SEEN_SUFFIX, type IntroSpec } from './intro';
import { fixedToolName } from './operations';

export const HELP_ID = 'help';
/** Samme panel, vist av seg selv én gang i Daglig, Blitz og Ekspedisjonen for den som ikke har lært utsnitt i kampanjen. */
export const FIRST_TOOLS_ID = 'first-tools';
/** Det samme for den som starter der uten å ha sett målet og byttet i w1-01. */
export const FIRST_SWAP_ID = 'first-swap';
/** Rammen med fast lengde er en ny gest også for den som kan «hold og dra», så den læres for seg i alle moduser. */
export const FIRST_FRAME_ID = `first${FIXED_SEEN_SUFFIX}`;
export const isFirstHelp = (id: string | undefined): boolean => id === FIRST_TOOLS_ID || id === FIRST_SWAP_ID || id === FIRST_FRAME_ID;
export const knowsFrame = (introsSeen: readonly string[]): boolean => introsSeen.some((id) => id.endsWith(FIXED_SEEN_SUFFIX));

/**
 * Hjelpepanelet for brettets tillatte verktøy, vist i introoverlayet. «locked» som mekanikk
 * gjør at første godtatte trekk lukker panelet, akkurat som en intro.
 */
export const helpSpec = (rules: Pick<Rules, 'allowedOps' | 'segmentLength'>): IntroSpec => {
  const ops = rules.allowedOps;
  const fixed = fixedToolName(rules);
  const segment = ops.has('rotate') || ops.has('mirror');
  const swap = ops.has('swap');
  const wild = ops.has('insertWild');
  const remove = ops.has('remove');
  const move = fixed !== null ? `${fixed}: dra rammen og velg ${ops.has('mirror') ? '⇋' : '⟲ eller ⟳'}.`
    : segment && swap ? 'Bytt: dra til naboen. Utsnitt: hold og dra.'
    : segment ? 'Utsnitt: hold og dra over flere brikker.'
      : swap ? 'Dra en brikke til naboen for å bytte.' : null;
  const hand = wild && remove ? 'Joker til et mellomrom. Brikke ned i Fjern.'
    : wild ? 'Dra jokeren fra hånden til et mellomrom.'
      : remove ? 'Dra en brikke ned i Fjern for å fjerne den.' : null;
  const goal = 'Rekken skal være lik fra begge sider.';
  // Kort form er én linje uten tittel på lave skjermer; gesten for utsnitt glemmes lettest.
  const compact = fixed !== null ? `${fixed}: trykk og dra rammen`
    : segment ? 'Hold og dra: velg et utsnitt'
    : wild && remove ? 'Joker inn · brikke ned i Fjern'
      : wild ? 'Dra jokeren inn i et mellomrom'
        : remove ? 'Dra en brikke ned i Fjern' : 'Dra en brikke til naboen';
  return {
    id: HELP_ID,
    mechanic: 'locked',
    title: 'Slik spiller du',
    text: [move, hand ?? goal].filter((line): line is string => line !== null).join('\n'),
    compactText: compact,
    gesture: fixed !== null ? 'drag' : segment ? 'hold' : hand !== null ? 'dragHand' : 'drag',
  };
};
