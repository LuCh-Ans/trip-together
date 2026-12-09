export const PRIMARY_STORAGE_KEY = 'moscow-trip-v1';
export const SECOND_STORAGE_KEY = 'trip-together-demo-friend-v1';
export const DATA_KEYS = [PRIMARY_STORAGE_KEY, SECOND_STORAGE_KEY] as const;
export type DemoAccount = 'primary' | 'friend';
export type DemoUser = {account:DemoAccount; id:string; name:string; email:string; storageKey:string};
export function demoUser(account:DemoAccount):DemoUser {
 let previous='self';
 try {previous=localStorage.getItem('moscow-participant')||'self';} catch { /* Existing browser-storage error is reported by the map. */ }
 return account==='primary'
  ? {account,id:previous,name:'Я',email:'demo@example.com',storageKey:PRIMARY_STORAGE_KEY}
  : {account,id:previous==='demo-friend'?'demo-friend-2':'demo-friend',name:'Друг',email:'friend@example.com',storageKey:SECOND_STORAGE_KEY};
}
