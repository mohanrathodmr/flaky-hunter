const RUNS_KEY='flakyhunter.runs.v1';
const SNAP_KEY='flakyhunter.snapshots.v1';

function read(key, fallback){
  try{ const v=localStorage.getItem(key); return v?JSON.parse(v):fallback; }
  catch{ return fallback; }
}
function write(key, value){
  try{ localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch{ return false; } // quota / private mode: app still works in-memory
}

export const store={
  loadRuns:()=>read(RUNS_KEY,[]),
  saveRuns:(runs)=>write(RUNS_KEY,runs),
  clearRuns:()=>{ try{localStorage.removeItem(RUNS_KEY);}catch{} },
  loadSnapshots:()=>read(SNAP_KEY,[]),
  saveSnapshot(snapshot){
    const all=read(SNAP_KEY,[]);
    all.unshift(snapshot);
    write(SNAP_KEY, all.slice(0,50));
    return all.slice(0,50);
  },
  deleteSnapshot(id){
    const all=read(SNAP_KEY,[]).filter(s=>s.id!==id);
    write(SNAP_KEY,all); return all;
  },
};
