import { Packet } from "../../engine/core.ts";
import { Stream } from "../../engine/core/net/stream.ts";

export enum HumanStatusType{
    DamageDealth,
    DamageTaken,
    Kills,
    TimeAlive,
    Score,
}
export enum GameOverType{
    Restart, // Press R To Restart
    Classic, // Classic Game Over
}
export enum FinishAction{
    Exit, // Return To Menu
    Restart, // Restart From The Last Checkpoint
    Respawn, // Respawn In The Same Game
    Custom, // Handled By The Mode
}
export type GameOver=({
    type:GameOverType.Restart
}|{
    type:GameOverType.Classic

    //status:Record<HumanStatusType,any>
})&{
    finish_action:FinishAction

    win:boolean
    dead:boolean
    killerID?:number
    killerName?:string
    killerBadge?:number
}

// Sent By The Client When The Player Accepts The Finish Action
export const finish_action_signal="finish_action"

const killer_name_size=32

export class GameoverPacket extends Packet{
    override ID: number=4
    override Name: string="gameover"

    gameover!:GameOver

    constructor(gameover?:GameOver){
        super()
        if(gameover)this.gameover=gameover
    }
    override encode(stream: Stream): void {
        const g=this.gameover
        stream.write_boolean_group(g.win,g.dead,g.killerID!==undefined,g.killerName!==undefined,g.killerBadge!==undefined)
        .write_uint8(g.type)
        .write_uint8(g.finish_action)
        if(g.killerID!==undefined)stream.write_id(g.killerID)
        if(g.killerName!==undefined)stream.write_string_sized(g.killerName,killer_name_size)
        if(g.killerBadge!==undefined)stream.write_uint16(g.killerBadge)
    }
    override decode(stream: Stream): void {
        const [win,dead,has_id,has_name,has_badge]=stream.read_boolean_group()
        this.gameover={
            type:stream.read_uint8() as GameOverType,
            finish_action:stream.read_uint8() as FinishAction,
            win,
            dead,
            killerID:has_id?stream.read_id():undefined,
            killerName:has_name?stream.read_string_sized(killer_name_size):undefined,
            killerBadge:has_badge?stream.read_uint16():undefined,
        }
    }
}
