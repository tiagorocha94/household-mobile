import { describeStorage } from './contract.ts';
import { MemoryStorage } from './memory.ts';

describeStorage('in-memory', async () => new MemoryStorage());
