import { portraitResource } from '@/application/canvas/data/portraitAnimations';
import { initialPortraitDatabase } from '@/application/canvas/state/portraitAnimations';
const images = import.meta.glob('/src/assets/images/chat/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const resolveReducedPortrait = (file: string) => images['/src/assets/images/chat/' + file] ?? '';
export const farmerPortrait = portraitResource(initialPortraitDatabase.characters.find(c => c.id === 'farmer')!, resolveReducedPortrait);
