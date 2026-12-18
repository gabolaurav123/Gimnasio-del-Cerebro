import type postgres from "postgres";
export type Entry = {name?:string;email?:string;phone?:string;country?:string;notes?:string;explicitPhone?:string;declaredName?:boolean};
export function clean(value:unknown, limit?:number):string;
export function senderPhone(...ids:string[]):string;
export function normalized(data:Entry, strict?:boolean):Required<Pick<Entry,"name"|"phone"|"email"|"country"|"notes">>;
export function sourceKey(channel:string,key:string):string;
export function initDirectory(sql:postgres.Sql):Promise<void>;
export function ingest(sql:postgres.Sql, input:{channel:string;sender?:string;event?:string;record?:string;data:Entry;manual?:boolean}):Promise<string|undefined>;
export function fromMessage(text:string,profile?:string,from?:string):Entry;
export function fromForm(fields:unknown[]):Entry;
export class DirectoryError extends Error { constructor(message:string,status?:number); status:number }
