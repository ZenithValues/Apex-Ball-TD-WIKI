// One EST-aware day key for every daily minigame.
//
// Ball Knowledge, Ballonomics and Balling already used utils/globalTime +
// getDailyKey. Ballinionaire and Memory Match used
// `new Date().toISOString().slice(0, 10)`, which rolls over at UTC midnight on
// the *device* clock — so the five games changed puzzles at different moments,
// and a visitor with a wrong system date got a different puzzle from everyone
// else. This indirection exists so that bug can only ever be fixed in one place.
export { getDailyKey as getDailyDayKey } from './ballKnowledgeTime';
