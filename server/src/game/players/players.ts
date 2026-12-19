import { type LoadoutPreset } from "common/scripts/definitions/utils.ts";
import { type Human } from "../instances/objects/human/human.ts";
import { JoinData } from "common/scripts/net/main_packet.ts";
import { type GameOver } from "common/scripts/net/gameover_packet.ts";
import { type PlayerConn } from "./conn.ts";

export interface PlayerStatus{
    kills:number
    deaths:number
    damage:number
    damage_taken:number
    score:number
    time_alive:number
}
export function DefaultPlayerStatus():PlayerStatus{
    return {kills:0,deaths:0,damage:0,damage_taken:0,score:0,time_alive:0}
}

export class Player<S=PlayerStatus>{
    human?:Human
    name:string=""
    join?:JoinData
    connected:boolean=true
    gameover?:GameOver
    constructor(public conn:PlayerConn,public status:S){
        conn.player=this
    }
    get id():number{
        return this.conn.id
    }
    get is_bot():boolean{
        return this.conn.is_bot
    }
    get alive():boolean{
        return this.human!==undefined&&!this.human.dead&&!this.human.destroyed
    }
}
export const DefaultHumanLoadout:LoadoutPreset={
    body:"body_1",
    body_tint:0xf0a93f,
    hair:"hair_1",
    hair_tint:0x222222,
    eyes:"eyes_1",
    shirt:"blue_shirt",
    legs:"blue_jeans_pants",
    foot:"black_shoes",
}

export class PlayersManager<S=PlayerStatus>{
    players=new Map<number,Player<S>>()
    by_human=new Map<number,Player<S>>()

    get count():number{
        return this.players.size
    }
    add(p:Player<S>){
        this.players.set(p.id,p)
        if(p.human)this.by_human.set(p.human.id,p)
    }
    remove(p:Player<S>){
        this.players.delete(p.id)
        if(p.human&&this.by_human.get(p.human.id)===p)this.by_human.delete(p.human.id)
    }
    get(id:number):Player<S>|undefined{
        return this.players.get(id)
    }
    of(h:Human|number):Player<S>|undefined{
        return this.by_human.get(typeof h==="number"?h:h.id)
    }
    set_human(p:Player<S>,h?:Human){
        if(p.human&&this.by_human.get(p.human.id)===p)this.by_human.delete(p.human.id)
        p.human=h
        if(h)this.by_human.set(h.id,p)
        p.conn.set_human(h)
    }
    list():Player<S>[]{
        return [...this.players.values()]
    }
    living():Player<S>[]{
        return this.list().filter((p)=>p.alive)
    }
    connected():Player<S>[]{
        return this.list().filter((p)=>p.connected)
    }
    clear(){
        this.players.clear()
        this.by_human.clear()
    }
    add_status(p:Player<S>|undefined,key:string,amount:number){
        if(!p)return
        const s=p.status as Record<string,unknown>
        if(typeof s[key]==="number")s[key]=(s[key] as number)+amount
    }
}
