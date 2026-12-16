import { portraitResource } from '@/iagro/use-cases/canvas/data/portraitAnimations';
import { initialPortraitDatabase } from '@/iagro/use-cases/canvas/state/portraitAnimations';
const images = import.meta.glob('/app/iagro/use-cases/assets/images/chat/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const resolveReducedPortrait = (file: string) => images['/app/iagro/use-cases/assets/images/chat/' + file] ?? '';
export const farmerPortrait = portraitResource(initialPortraitDatabase.characters.find(c => c.id === 'farmer')!, resolveReducedPortrait);
