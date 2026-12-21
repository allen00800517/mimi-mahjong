// v1.87 · Finished matches (up to 20) live under their own key and are written only when the list changes. They used to
// travel inside the table save, which is rewritten after every move, so saving got slower with every match played.
export const HISTORY_KEY='mimi-tw-completed-1',HISTORY_LIMIT=20;
export class MatchHistory{
 constructor(storage){this.storage=storage;this.saved=null;this.blocked=false;}
 // Unreadable data is never overwritten: blocked keeps the bytes and the caller falls back to the table save.
 read(){try{const raw=this.storage.getItem(HISTORY_KEY);if(raw===null||raw===undefined)return [];const list=JSON.parse(raw);if(!Array.isArray(list))throw Error('history');return list.slice(-HISTORY_LIMIT);}catch{this.blocked=true;return [];}}
 write(list){if(this.blocked)return false;if(list===this.saved)return true;try{this.storage.setItem(HISTORY_KEY,JSON.stringify(list));this.saved=list;return true;}catch{return false;}}
}
