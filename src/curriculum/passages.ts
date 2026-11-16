// src/curriculum/passages.ts
// Free-play texts. All public domain (Mother Goose nursery rhymes and Aesop
// fables), chosen to be child-friendly and pleasant to type.
import type { Passage, PassageCategory } from './types';

export const PASSAGE_CATEGORY_ORDER: PassageCategory[] = ['rhymes', 'fables', 'tales', 'gauntlets'];

export const PASSAGE_CATEGORY_TITLES: Record<PassageCategory, string> = {
  rhymes: 'Rhymes',
  fables: 'Fables',
  tales: 'Tales',
  gauntlets: 'Gauntlets',
};

export const PASSAGES: Passage[] = [
  // --- Rhymes (Mother Goose) ---
  {
    id: 'hey-diddle', title: 'Hey, diddle, diddle', category: 'rhymes',
    text: 'Hey, diddle, diddle! The cat and the fiddle, the cow jumped over the moon; the little dog laughed to see such sport, and the dish ran away with the spoon.',
  },
  {
    id: 'hickory-dickory', title: 'Hickory, dickory, dock', category: 'rhymes',
    text: 'Hickory, dickory, dock! The mouse ran up the clock. The clock struck one, the mouse ran down, hickory, dickory, dock!',
  },
  {
    id: 'twinkle', title: 'Twinkle, twinkle', category: 'rhymes',
    text: 'Twinkle, twinkle, little star, how I wonder what you are! Up above the world so high, like a diamond in the sky. Twinkle, twinkle, little star, how I wonder what you are!',
  },
  {
    id: 'humpty-dumpty', title: 'Humpty Dumpty', category: 'rhymes',
    text: "Humpty Dumpty sat on a wall, Humpty Dumpty had a great fall; all the king's horses and all the king's men could not put Humpty together again.",
  },
  {
    id: 'jack-and-jill', title: 'Jack and Jill', category: 'rhymes',
    text: 'Jack and Jill went up the hill to fetch a pail of water. Jack fell down and broke his crown, and Jill came tumbling after.',
  },
  {
    id: 'miss-muffet', title: 'Little Miss Muffet', category: 'rhymes',
    text: 'Little Miss Muffet sat on a tuffet, eating her curds and whey; along came a spider, who sat down beside her, and frightened Miss Muffet away.',
  },

  // --- Fables (Aesop) ---
  {
    id: 'belling-the-cat', title: 'Belling the cat', category: 'fables',
    text: 'The mice held a meeting about the cat. "She sneaks up on us," said a young mouse. "Let us tie a bell around her neck. Then we will hear her coming." All the mice cheered. Then a wise old mouse asked, "And who will bell the cat?" Nobody said a word. Saying is one thing; doing is another.',
  },
  {
    id: 'fox-and-the-grapes', title: 'The fox and the grapes', category: 'fables',
    text: 'A hungry fox saw ripe grapes on a high vine. He backed up, ran, and jumped. He jumped again and again, but the grapes were too high. At last he trotted off, nose in the air, saying, "They are sour anyway." Some people scorn what they cannot reach.',
  },
  {
    id: 'golden-goose', title: 'The golden goose', category: 'fables',
    text: 'A farmer had a goose that laid one golden egg every day. He grew greedy and thought, "All the eggs must be inside her at once." He cut the goose open and found nothing at all. Now he had neither eggs nor goose. Greed often loses everything.',
  },
  {
    id: 'fox-and-the-stork', title: 'The fox and the stork', category: 'fables',
    text: 'A fox asked a stork to dinner and served soup in a flat dish. The stork could not drink a drop. Later the stork asked the fox to dinner and served the meal in a tall jar with a narrow neck. The fox could not eat a bite. "You served me as I served you," said the stork. A trickster must expect tricks.',
  },

  // --- Tales ---
  {
    id: 'bundle-of-sticks', title: 'The bundle of sticks', category: 'tales',
    text: 'A father had sons who quarreled all day. One morning he gave each son a single stick. "Break it," he said, and each son snapped his stick easily. Then he tied the sticks into one bundle. Now even the strongest son could not break it. "Stay together," said the father, "and no one can break you." Together, you are strong.',
  },
  {
    id: 'town-mouse', title: 'The town mouse and the country mouse', category: 'tales',
    text: 'A town mouse visited his cousin in the country. The country mouse offered simple food: grain, roots, and acorns. "How can you live on this?" said the town mouse. "Come to town and taste the good life." In town they found a feast on a table, but every time they took a bite, dogs and people chased them away. "Your feast is fine," said the country mouse, "but I will take my quiet corn in peace." Better simple and safe than rich and afraid.',
  },
  {
    id: 'rooster-and-lion', title: 'The rooster and the lion', category: 'tales',
    text: 'A lion was about to eat a rooster when the rooster crowed loudly. The lion backed away, for it is said that lions fear a rooster\'s crow. The rooster strutted proudly. Just then a hunter came by and caught the rooster in his net. Do not be proud of escaping one danger; another may be waiting.',
  },

  // --- Gauntlets ---
  {
    id: 'pangram-run', title: 'Pangram run', category: 'gauntlets',
    text: 'The quick brown fox jumps over the lazy dog. How vexingly quick daft zebras jump! Pack my box with five dozen juicy plums.',
  },
  {
    id: 'number-dash', title: 'Number dash', category: 'gauntlets',
    text: 'Count with me: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10; then 20, 30, 40, 50; then 100, 200, 300! Room 42 has 20 cats and 3 dogs.',
  },
  {
    id: 'symbol-storm', title: 'Symbol storm', category: 'gauntlets',
    text: '! @ # $ % ^ & * ( ) - _ = + [ ] { } / ? < > : ; and user@keybo.dev says #1 typing is 100% fun!',
  },
];

export function getPassage(id: string | null): Passage | undefined {
  if (!id) return undefined;
  return PASSAGES.find((p) => p.id === id);
}
